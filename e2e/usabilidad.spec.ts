import { test, expect, type Page } from '@playwright/test'
import { db } from '../src/lib/store/db'
import { CLAVE_DEMO, sembrarDemo } from './demo'
import { elegirVista } from './vistas'
import { event, task } from './unit/fixtures'

// La revisión de usabilidad del 27-12-2026, de punta a punta en modo demo: el día elegido en
// el calendario, la cabecera que no se pierde al bajar, la casilla de las tareas y su
// confirmación, el aviso de una tarea que se repite, «N tareas», «Una tarea» desde el
// calendario, el buscador con tareas y los arreglos de Comidas, Finanzas, Documentos,
// Notas y Cumpleaños.
//
// El reloj es el miércoles 17 de junio de 2026, el día en que está sembrada la demo.

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

const A_LAS = (hora: string) => new Date(`2026-06-17T${hora}:00`)

const tareaGuardada = (page: Page, id: string) =>
  page.evaluate(([clave, i]) => {
    const tareas = JSON.parse(localStorage.getItem(clave) ?? '{}').tasks ?? []
    const t = tareas.find((x: { id: string }) => x.id === i)
    return t ? { completed: t.completed, due_date: t.due_date } : null
  }, [CLAVE_DEMO, id] as const)

test.describe('el día elegido en el calendario', () => {
  test('tocar el martes 23 en la Semana lo elige: el + propone el 23, lo dice, y Día enseña el 23', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('09:40'))
    await page.goto('/calendar')
    await elegirVista(page, 'Semana')

    const martes = page.locator('[data-tira-semana]').getByRole('button', { name: /^martes, 23 de junio/ })
    await martes.click()
    await expect(martes).toHaveAttribute('aria-pressed', 'true')

    await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
    const alta = page.getByRole('dialog', { name: 'Apuntar en el calendario' })
    await expect(alta.locator('#event-date')).toHaveValue('2026-06-23')
    // El formulario dice a qué día va, sin tener que abrir el campo de la fecha.
    await expect(alta.locator('[data-fecha-destino]')).toContainText('martes 23 de junio')
    // Y que el plan, por ahora, no avisa: la campana y quién lo recibe.
    await expect(alta.locator('[data-aviso-del-plan]')).toContainText('Sin aviso')
    await page.keyboard.press('Escape')
    await expect(alta).toHaveAttribute('inert', '')

    await elegirVista(page, 'Día')
    await expect(page.locator('[data-cabecera-calendario]')).toContainText('23')
  })

  for (const vista of ['Día', 'Semana'] as const) {
    for (const hora of ['09:40', '17:30']) {
      test(`en ${vista} a las ${hora}, la cabecera${vista === 'Semana' ? ' y la tira de los días' : ''} siguen a la vista al bajar`, async ({ page }) => {
        await page.clock.setFixedTime(A_LAS(hora))
        await page.goto('/calendar')
        await elegirVista(page, vista)
        await expect(page.locator('[data-ahora]')).toBeVisible()
        await page.waitForTimeout(400)

        for (const bajar of [0, 500]) {
          await page.evaluate(y => window.scrollBy(0, y), bajar)
          await page.waitForTimeout(150)
          const cabecera = (await page.locator('[data-cabecera-calendario]').boundingBox())!
          expect(cabecera.y, `la cabecera no se va (bajando ${bajar} px)`).toBeGreaterThanOrEqual(0)
          expect(cabecera.y + cabecera.height, `la cabecera queda bajo la barra (bajando ${bajar} px)`).toBeLessThanOrEqual(120)
          await expect(page.locator('[data-cabecera-calendario]').getByRole('button', { name: 'Apuntar algo' })).toBeInViewport()
          if (vista === 'Semana') {
            const tira = (await page.locator('[data-tira-semana]').boundingBox())!
            expect(tira.y, `la tira de los días, pegada bajo la cabecera (bajando ${bajar} px)`).toBeGreaterThanOrEqual(cabecera.y + cabecera.height - 1)
            expect(tira.y, `la tira de los días no se va (bajando ${bajar} px)`).toBeLessThanOrEqual(170)
          }
        }
      })
    }
  }
})

test.describe('las tareas se ven como tareas', () => {
  // Tres planes y una tarea el lunes 22: la marca de la tarea no puede quedarse fuera por los planes.
  const lunes = '2026-06-22'
  const datos = {
    events: [
      ...db.events,
      event({ id: 'u-p1', title: 'Plan uno', start_at: `${lunes}T09:00:00` }),
      event({ id: 'u-p2', title: 'Plan dos', start_at: `${lunes}T12:00:00` }),
      event({ id: 'u-p3', title: 'Plan tres', start_at: `${lunes}T18:00:00` }),
    ],
    tasks: [...db.tasks, task({ id: 'u-t1', title: 'Tarea del lunes', due_date: lunes })],
  }

  test('con tres planes y una tarea, el día del mes enseña la marca de la tarea', async ({ page }) => {
    await sembrarDemo(page, datos)
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/calendar')
    await elegirVista(page, 'Mes')
    const celda = page.getByRole('button', { name: /^lunes, 22 de junio/ })
    await expect(celda.locator('[data-marca="tarea"]')).toHaveCount(1)
    await expect(celda.locator('[data-marca="plan"]')).not.toHaveCount(0)
  })

  test('con tres planes y una tarea, el día de la semana de Inicio enseña la marca de la tarea', async ({ page }) => {
    await sembrarDemo(page, datos)
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    const semana = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Esta semana' }) })
    const celda = semana.getByRole('button', { name: /^lunes, 22 de junio/ })
    await expect(celda.locator('[data-marca="tarea"]')).toHaveCount(1)
  })

  test('marcar «Dar la vitamina a Cris», que se repite cada día, dice cuándo toca y «Deshacer» la devuelve', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('09:40'))
    await page.goto('/tasks')
    await page.getByRole('button', { name: 'Marcar "Dar la vitamina a Cris" como completada' }).first().click()
    const aviso = page.getByRole('status').filter({ hasText: 'Hecha hoy' })
    await expect(aviso).toContainText('Hecha hoy · Próxima vez, mañana')
    await expect.poll(() => tareaGuardada(page, 't1')).toEqual({ completed: false, due_date: '2026-06-18' })

    await page.getByRole('button', { name: 'Deshacer' }).click()
    await expect.poll(() => tareaGuardada(page, 't1')).toEqual({ completed: false, due_date: '2026-06-17' })
  })

  // La tarea de mañana, marcada desde los tres sitios donde sale: siempre la misma pregunta, con su
  // nombre y su fecha. Cancelar la deja como estaba; confirmar la marca.
  const desde: { donde: string; abrir: (page: Page) => Promise<void>; casilla: (page: Page) => ReturnType<Page['locator']> }[] = [
    {
      donde: 'Inicio',
      abrir: async page => { await page.goto('/home') },
      casilla: page => page.locator('section').filter({ has: page.getByRole('heading', { name: 'Esta semana' }) })
        .getByRole('button', { name: 'Marcar "Llamar al seguro del coche" como completada' }),
    },
    {
      donde: 'Tareas',
      abrir: async page => { await page.goto('/tasks') },
      casilla: page => page.getByRole('button', { name: 'Marcar "Llamar al seguro del coche" como completada' }).first(),
    },
    {
      donde: 'la agenda',
      abrir: async page => {
        await page.goto('/calendar')
        await elegirVista(page, 'Agenda')
        await page.getByRole('searchbox', { name: 'Buscar en el calendario' }).fill('seguro')
      },
      casilla: page => page.getByRole('button', { name: 'Marcar "Llamar al seguro del coche" como completada' }).first(),
    },
  ]
  for (const { donde, abrir, casilla } of desde) {
    test(`la tarea de mañana, marcada desde ${donde}, pregunta con su nombre y su fecha; cancelar la deja y confirmar la marca`, async ({ page }) => {
      await page.clock.setFixedTime(A_LAS('14:00'))
      await abrir(page)
      await casilla(page).click()
      const pregunta = page.getByRole('dialog', { name: 'Confirmar tarea' })
      await expect(pregunta.locator('[data-tarea-a-confirmar]')).toHaveText('Llamar al seguro del coche')
      await expect(pregunta).toContainText('jueves 18 de junio')
      await pregunta.getByRole('button', { name: 'Cancelar' }).click()
      await expect(pregunta).toHaveAttribute('inert', '')
      expect(await tareaGuardada(page, 't3')).not.toEqual(expect.objectContaining({ completed: true }))

      await casilla(page).click()
      await pregunta.getByRole('button', { name: 'Sí, marcar como hecha' }).click()
      await expect.poll(() => tareaGuardada(page, 't3')).toEqual({ completed: true, due_date: '2026-06-18' })
    })
  }

  test('buscar «seguro» en la agenda encuentra los planes y la tarea, cada uno dicho', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('09:40'))
    await page.goto('/calendar')
    await elegirVista(page, 'Agenda')
    await page.getByRole('searchbox', { name: 'Buscar en el calendario' }).fill('seguro')
    const resultados = page.locator('[data-resultado]')
    await expect(resultados.filter({ hasText: 'Llamar al seguro del coche' })).toContainText('Tarea')
    await expect(resultados.filter({ hasText: 'Renovar el seguro del coche' })).toContainText('Plan')
  })

  test('«2 tareas» en la Semana abre las de ese día', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('09:40'))
    await page.goto('/calendar')
    await elegirVista(page, 'Semana')
    await page.getByRole('button', { name: /^Ver las 2 tareas del jueves, 18 de junio/ }).click()
    const hoja = page.locator('[role="dialog"]:not([inert])').filter({ has: page.locator('[data-tareas-del-dia]') })
    await expect(hoja).toContainText('Llamar al seguro del coche')
    await expect(hoja).toContainText('Poner una lavadora')
  })

  test('«Una tarea» desde el + del calendario abre la tarea con el día elegido', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('09:40'))
    await page.goto('/calendar')
    await elegirVista(page, 'Semana')
    await page.locator('[data-tira-semana]').getByRole('button', { name: /^sábado, 20 de junio/ }).click()
    await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
    await page.locator('#event-kind').selectOption('tarea')
    const tarea = page.getByRole('dialog', { name: 'Nueva tarea' })
    await expect(tarea).not.toHaveAttribute('inert', '')
    await expect(tarea.locator('#task-due')).toHaveValue('2026-06-20')
  })
})

test.describe('el resto de pantallas', () => {
  test('el gasto y el ingreso se eligen arriba del apunte, con su nombre', async ({ page }) => {
    await page.goto('/finances')
    await page.getByRole('button', { name: 'Nuevo apunte', exact: true }).first().click()
    const grupo = page.locator('[role="dialog"]:not([inert])').getByRole('group', { name: 'Qué es' })
    await expect(grupo.getByRole('button', { name: 'Un gasto' })).toHaveAttribute('aria-pressed', 'true')
    await grupo.getByRole('button', { name: 'Un ingreso' }).click()
    await expect(grupo.getByRole('button', { name: 'Un ingreso' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('un documento se abre desde su tarjeta, y su ficha es otro botón', async ({ page }) => {
    await page.goto('/docs')
    const tarjeta = page.getByRole('article').filter({ hasText: 'Seguro del coche' })
    await expect(tarjeta.getByRole('button', { name: 'Abrir «Seguro del coche»' })).toBeVisible()
    await tarjeta.getByRole('button', { name: 'Editar la ficha de «Seguro del coche»' }).click()
    await expect(page.getByRole('dialog', { name: 'Editar documento' })).not.toHaveAttribute('inert', '')
  })

  test('una nota se lee entera sin abrir el formulario', async ({ page }) => {
    await page.goto('/notes')
    const tarjeta = page.getByRole('article', { name: 'Wifi de casa' })
    await expect(tarjeta).toContainText('Clave: casa-tranquila-2026')
    await expect(tarjeta.getByRole('button', { name: 'Editar la nota «Wifi de casa»' })).toBeVisible()
  })

  test('cada cumpleaños dice qué pasa al tocarlo: editarlo aquí o ir a su ficha', async ({ page }) => {
    await page.goto('/birthdays')
    await expect(page.locator('main').getByText('En su ficha').first()).toBeVisible()
  })

  test('copiar una comida avisa de lo que va a sustituir', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('09:40'))
    await page.goto('/meals')
    await page.getByRole('button', { name: 'Esta semana', exact: true }).click()
    await page.getByRole('button', { name: /^Copiar menú del/ }).and(page.locator(':enabled')).first().click()
    const aviso = page.locator('[role="dialog"]:not([inert]) [data-aviso-de-copia]')
    await expect(aviso).toBeVisible()
    await expect(aviso).toHaveAttribute('data-aviso-de-copia', /^(sustituye|libre)$/)
  })
})
