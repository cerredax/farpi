import { test, expect, type Page } from '@playwright/test'
import { db } from '../src/lib/store/db'
import { CLAVE_DEMO, sembrarDemo } from './demo'
import { elegirVista } from './vistas'
import { event, task } from './unit/fixtures'
import { es } from '../src/lib/i18n/es'
import { CLAVE_TIEMPO_DE_EJEMPLO, cuandoLlueve, estadoDelTiempo, horasDeDemoDe, LLUVIA_POR_HORAS, previsionDeDemo, resumenDeLluvia } from '../src/lib/tiempo'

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
  // Tres planes y una tarea el lunes 22: se cuentan los dos, «● 3» y «□ 1», cada uno con su número.
  // Y además **una ausencia y el tiempo** (con ciudad): los recuentos, la temperatura y la franja de quien
  // falta tienen que caber en la misma celda sin salirse de ella.
  const lunes = '2026-06-22'
  const datos = {
    families: [{ ...db.families[0], weather_city: 'Madrid', weather_lat: 40.42, weather_lon: -3.7 }],
    events: [
      ...db.events,
      event({ id: 'u-p1', title: 'Plan uno', start_at: `${lunes}T09:00:00` }),
      event({ id: 'u-p2', title: 'Plan dos', start_at: `${lunes}T12:00:00` }),
      event({ id: 'u-p3', title: 'Plan tres', start_at: `${lunes}T18:00:00` }),
      event({ id: 'u-v1', title: 'Vacaciones', kind: 'vacaciones', member_id: 'm1', all_day: true, start_at: `${lunes}T00:00:00`, end_at: `${lunes}T23:59:00` }),
    ],
    tasks: [...db.tasks, task({ id: 'u-t1', title: 'Tarea del lunes', due_date: lunes })],
  }

  /** Lo que se sale de la celda: cada recuento, cada franja y el tiempo, contra la caja del botón del día. */
  const fueraDeLaCelda = (celda: ReturnType<Page['locator']>) => celda.evaluate(el => {
    const caja = el.getBoundingClientRect()
    return [...el.querySelectorAll<HTMLElement>('[data-recuento], [data-franja], [data-tiempo]')]
      .map(m => ({ que: m.dataset.recuento ?? m.dataset.franja ?? 'tiempo', r: m.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && (r.left < caja.left - 0.5 || r.right > caja.right + 0.5 || r.top < caja.top - 0.5 || r.bottom > caja.bottom + 0.5))
      .map(({ que }) => que)
  })

  test('con tres planes y una tarea, el día del mes cuenta «● 3» y «□ 1»', async ({ page }) => {
    await sembrarDemo(page, datos)
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/calendar')
    await elegirVista(page, 'Mes')
    const celda = page.getByRole('button', { name: /^lunes, 22 de junio/ })
    await expect(celda.locator('[data-recuento="planes"]')).toHaveText('3')
    await expect(celda.locator('[data-recuento="tareas"]')).toHaveText('1')
    // El plan es un punto lleno y la tarea un cuadrado hueco: la forma basta para distinguirlos, sin mirar el
    // color. Y el cuadrado es **mucho más pequeño** que la casilla de completar una tarea (20 px), y sin botón.
    const forma = (recuento: string) => celda.locator(`[data-recuento="${recuento}"] > span`).first().evaluate(el => {
      const c = getComputedStyle(el)
      return { fondo: c.backgroundColor, borde: c.borderTopWidth, redondo: c.borderRadius, ancho: el.getBoundingClientRect().width }
    })
    const tarea = await forma('tareas')
    expect(tarea.fondo, 'el cuadrado de las tareas es hueco').toBe('rgba(0, 0, 0, 0)')
    // 1,5 px en CSS; Chromium lo ajusta a píxeles del dispositivo y puede devolver 1.
    expect(parseFloat(tarea.borde), 'el cuadrado tiene borde').toBeGreaterThanOrEqual(1)
    expect(tarea.ancho).toBeLessThanOrEqual(10)
    expect((await forma('planes')).redondo, 'el plan es un círculo').not.toBe(tarea.redondo)
    await expect(celda.getByRole('button')).toHaveCount(0)
    // Los recuentos y quién falta, en palabras, en la etiqueta del día.
    await expect(celda).toHaveAttribute('aria-label', /3 planes, 1 tarea, Carlos de vacaciones/)
    await expect(celda.locator('[data-franja="vacaciones"]')).toHaveCount(1)
    // Con la ausencia y el tiempo en la misma celda, nada se sale de ella.
    await expect(celda.locator('[data-tiempo]')).toBeVisible()
    expect(await fueraDeLaCelda(celda)).toEqual([])
  })

  test('con tres planes y una tarea, el día de la semana de Inicio cuenta «● 3» y «□ 1»', async ({ page }) => {
    await sembrarDemo(page, datos)
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    const semana = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Esta semana' }) })
    const celda = semana.getByRole('button', { name: /^lunes, 22 de junio/ })
    await expect(celda.locator('[data-recuento="planes"]')).toHaveText('3')
    await expect(celda.locator('[data-recuento="tareas"]')).toHaveText('1')
    await expect(celda).toHaveAttribute('aria-label', /3 planes, 1 tarea/)
    await expect(celda.locator('[data-tiempo]')).toBeVisible()
    expect(await fueraDeLaCelda(celda)).toEqual([])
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
      // La semana arranca en hoy (28-12-2026): se elige el jueves 18 para ver su detalle.
      abrir: async page => {
        await page.goto('/home')
        await page.locator('#semana-de-inicio').getByRole('button', { name: /^jueves, 18 de junio/ }).click()
      },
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

test.describe('el tiempo del día elegido', () => {
  // Una previsión de ejemplo: hoy llueve de 8 a 9 y de 17 a 19 (hasta 57 %); el viernes 19 el proveedor no
  // da la lluvia; el sábado 20 no llueve; y el domingo 21, el quinto día, llueve pero aún no tiene horas.
  const dias = previsionDeDemo(new Date(2026, 5, 17))
  dias[0] = { ...dias[0], lluvia: 57, codigo: 61 }
  dias[2] = { ...dias[2], lluvia: null }
  dias[3] = { ...dias[3], lluvia: 0, codigo: 0 }
  dias[4] = { ...dias[4], lluvia: 70, codigo: 61 }
  const horas = horasDeDemoDe(dias).map(h =>
    h.fecha === '2026-06-17' ? { ...h, lluvia: h.hora === 8 ? 50 : h.hora === 17 || h.hora === 18 ? 57 : 5 }
    : h.fecha === '2026-06-19' ? { ...h, lluvia: null }
    : h)
  const t = es.calendario.tiempo
  const DOS_TRAMOS = `${t.lluviaPosible(t.dosTramos(8, 9, 17, 19))} · ${t.hasta(57)}`

  async function preparar(page: Page) {
    await sembrarDemo(page, { families: [{ ...db.families[0], weather_city: 'Madrid', weather_lat: 40.42, weather_lon: -3.7 }] })
    await page.addInitScript(([clave, valor]) => localStorage.setItem(clave, valor), [CLAVE_TIEMPO_DE_EJEMPLO, JSON.stringify({ dias, horas })] as const)
    await page.clock.setFixedTime(A_LAS('09:40'))
  }

  const panel = (page: Page, dia: string) => page.getByRole('region', { name: `Qué hay el ${dia}` })

  const hojaDelTiempo = (page: Page) => page.getByRole('dialog', { name: t.tituloDeHoy })

  test('el tiempo de hoy se abre encima: los dos tramos, la ciudad, la máxima y la mínima, y qué plan coincide', async ({ page }) => {
    await preparar(page)
    await page.goto('/home')
    await expect(page.locator('[data-lluvia-de-hoy]')).toHaveText(DOS_TRAMOS)
    // La pista de que se toca: el chevrón, dentro del botón.
    await expect(page.locator('[data-ver-tiempo-de-hoy] [data-pista-de-toque]')).toBeVisible()

    await page.locator('[data-ver-tiempo-de-hoy]').click()
    const hoja = hojaDelTiempo(page)
    await expect(hoja).not.toHaveAttribute('inert', '')
    await expect(hoja.locator('[data-ciudad-del-sheet]')).toHaveText('Madrid')
    await expect(hoja.locator('[data-temperaturas]')).toHaveText(`${t.maxima(dias[0].max)} · ${t.minima(dias[0].min)}`)
    await expect(hoja.locator('[data-lluvia-del-sheet]')).toHaveText(DOS_TRAMOS)
    await expect(hoja).not.toContainText(t.sinHorasAun)
    // La reunión de las 18:30 cae en la lluvia de 17 a 19; el pediatra de las 10:30, entre los dos tramos, no.
    await expect(hoja.locator('[data-plan-con-lluvia]')).toHaveText([t.coincideConLaLluvia('Reunión de vecinos', '18:30', t.tramo(17, 19))])
    await expect(hoja.locator('[data-ver-por-horas]')).toHaveAttribute('href', '/calendar?dia=2026-06-17&porHoras=1')
    // «El tiempo de Madrid, la ciudad de la casa · Se cambia en Ajustes» ya no está en la hoja, a ningún ancho
    // (28-12-2026): la ciudad se cambia una vez y la línea no aportaba nada.
    await expect(hoja.locator('[data-ciudad-del-tiempo]')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(hoja).toHaveAttribute('inert', '')
  })

  // **El tiempo hora a hora, en el sheet del día** (28-12-2026): la semana del móvil no tiene sitio para decirlo en sus
  // columnas, así que tocar el tiempo de un día lo enseña aquí, de 7 a 21, sin ir a la vista Día.
  const tiraDe = (hoja: ReturnType<Page['getByRole']>) => hoja.getByRole('group', { name: t.horaAHora })
  const leerTira = (hoja: ReturnType<Page['getByRole']>) => tiraDe(hoja).evaluate(caja => ({
    desplazada: caja.scrollLeft,
    seDesliza: caja.scrollWidth > caja.clientWidth,
    izquierda: caja.getBoundingClientRect().left,
    horas: [...caja.querySelectorAll<HTMLElement>('[data-hora-de-la-tira]')].map(el => ({
      clave: el.getAttribute('data-hora-de-la-tira')!,
      etiqueta: el.getAttribute('aria-label')!,
      texto: el.innerText.replace(/\s+/g, ' ').trim(),
      fondo: getComputedStyle(el).backgroundColor,
      izquierda: el.getBoundingClientRect().left,
    })),
  }))

  test('en la semana del móvil, tocar el tiempo de un día enseña su tiempo hora a hora', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await page.locator('[data-columna-pegada="2026-06-18"]').getByRole('button', { name: /^Elegir jueves, 18 de junio y ver su tiempo/ }).click()
    const hoja = page.getByRole('dialog', { name: t.tituloDelDia('jueves 18') })
    await expect(hoja).not.toHaveAttribute('inert', '')
    await expect(tiraDe(hoja)).toBeVisible()

    const tira = await leerTira(hoja)
    const esperadas = horas.filter(h => h.fecha === '2026-06-18' && h.hora >= 7 && h.hora < 22)
    expect(tira.horas.map(h => h.clave)).toEqual(esperadas.map(h => `2026-06-18T${String(h.hora).padStart(2, '0')}`))
    for (const [i, h] of esperadas.entries()) {
      const vista = tira.horas[i]
      expect(vista.etiqueta).toBe(t.deLaHora(h.hora, t.estados[estadoDelTiempo(h.codigo)!.estado], h.temp, h.lluvia))
      expect(vista.texto, `${h.hora} h`).toContain(`${h.hora} h`)
      expect(vista.texto, `${h.hora} h`).toContain(`${h.temp}°`)
      // El 0 % no se dice; lo demás, con su porcentaje, y lo que llueve sobre azul.
      if (h.lluvia) expect(vista.texto, `${h.hora} h`).toContain(`${h.lluvia} %`)
      else expect(vista.texto, `${h.hora} h`).not.toContain('%')
      expect(vista.fondo === 'rgb(227, 238, 247)', `${h.hora} h ${h.lluvia} %`).toBe((h.lluvia ?? 0) >= LLUVIA_POR_HORAS)
    }
    // Otro día que no es hoy arranca en las 7, y la tira se desliza sin mover la página.
    expect(tira.desplazada).toBe(0)
    expect(tira.seDesliza).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('el tiempo de hoy lleva la tira y arranca en la hora en curso', async ({ page }) => {
    await preparar(page)
    await page.goto('/home')
    await page.locator('[data-ver-tiempo-de-hoy]').click()
    const hoja = hojaDelTiempo(page)
    await expect(tiraDe(hoja)).toBeVisible()
    const tira = await leerTira(hoja)
    // A las 9:40, la de las 9 es la primera a la vista (con 20 px de aire), y la de las 8 —la lluvia de la mañana— va en azul.
    const nueve = tira.horas.find(h => h.clave === '2026-06-17T09')!
    expect(tira.desplazada).toBeGreaterThan(0)
    expect(nueve.izquierda - tira.izquierda).toBeCloseTo(20, 0)
    const ocho = tira.horas.find(h => h.clave === '2026-06-17T08')!
    expect(ocho.fondo).toBe('rgb(227, 238, 247)')
    expect(ocho.texto).toContain('50 %')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('elegir mañana, abrir el tiempo de hoy y cerrarlo deja mañana elegido y la página donde estaba', async ({ page }) => {
    await preparar(page)
    await page.goto('/home')
    await page.getByRole('button', { name: /^jueves, 18 de junio/ }).click()
    await expect(panel(page, '18 de junio')).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, 40))
    await page.waitForTimeout(150)
    const antes = await page.evaluate(() => window.scrollY)

    await page.locator('[data-ver-tiempo-de-hoy]').click()
    await expect(hojaDelTiempo(page)).not.toHaveAttribute('inert', '')
    expect(await page.evaluate(() => window.scrollY), 'abrirlo no mueve la página').toBe(antes)
    await page.keyboard.press('Escape')
    await expect(hojaDelTiempo(page)).toHaveAttribute('inert', '')
    await page.waitForTimeout(150)
    expect(await page.evaluate(() => window.scrollY), 'cerrarlo tampoco').toBe(antes)
    // El detalle de la semana sigue en el jueves: tocar el tiempo ya no elige hoy.
    await expect(panel(page, '18 de junio')).toBeVisible()
    await expect(panel(page, '17 de junio')).toHaveCount(0)
  })

  test('«Ver por horas» abre Día en hoy con el tiempo de cada hora desplegado', async ({ page }) => {
    await preparar(page)
    await page.goto('/home')
    await page.locator('[data-ver-tiempo-de-hoy]').click()
    await hojaDelTiempo(page).locator('[data-ver-por-horas]').click()
    await expect(page).toHaveURL(/\/calendar\?dia=2026-06-17&porHoras=1/)
    await expect(page.locator('header button[aria-haspopup="menu"]')).toHaveText(/Día/)
    await expect(page.getByRole('button', { name: t.porHoras })).toHaveAttribute('aria-expanded', 'true')
    await expect.poll(() => page.locator('[data-eje] [data-tiempo-hora]').count()).toBeGreaterThan(0)
  })

  test('con una ciudad de nombre largo, el tiempo de hoy cabe a 390 px', async ({ page }) => {
    const ciudad = 'Villanueva de la Cañada del Monte de las Encinas'
    await sembrarDemo(page, { families: [{ ...db.families[0], weather_city: `${ciudad}, Comunidad de Madrid`, weather_lat: 40.42, weather_lon: -3.7 }] })
    await page.addInitScript(([clave, valor]) => localStorage.setItem(clave, valor), [CLAVE_TIEMPO_DE_EJEMPLO, JSON.stringify({ dias, horas })] as const)
    await page.clock.setFixedTime(A_LAS('09:40'))
    await page.goto('/home')
    await page.locator('[data-ver-tiempo-de-hoy]').click()
    const hoja = hojaDelTiempo(page)
    await expect(hoja.locator('[data-ciudad-del-sheet]')).toHaveText(ciudad)
    const caja = (await hoja.locator('[data-ciudad-del-sheet]').boundingBox())!
    expect(caja.x + caja.width).toBeLessThanOrEqual(390)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('el detalle de la semana de Inicio usa las horas de cada día y no dice que faltan', async ({ page }) => {
    await preparar(page)
    await page.goto('/home')
    const detalle = panel(page, '17 de junio')
    // Hoy está elegido de entrada (28-12-2026).
    await expect(detalle.locator('[data-dia-del-panel]')).toContainText('Hoy')
    // La línea «El tiempo de…, la ciudad de la casa · Se cambia en Ajustes» ya no existe (28-12-2026).
    await expect(detalle.locator('[data-ciudad-del-tiempo]')).toHaveCount(0)
    await expect(detalle.locator('[data-lluvia-del-dia]')).toHaveText(`· ${DOS_TRAMOS}`)
    await expect(detalle).not.toContainText(t.sinHorasAun)
    // Lo que se lee y lo que se oye dicen lo mismo: los dos tramos, no uno de 8 a 19.
    await expect(detalle.locator('[data-tiempo]')).toHaveAttribute('aria-label', new RegExp(`lluvia ${t.dosTramos(8, 9, 17, 19)}$`))

    // La tira de Inicio: otro día usa las horas de ese día.
    await page.getByRole('button', { name: /^jueves, 18 de junio/ }).click()
    const delJueves = cuandoLlueve(resumenDeLluvia(horas.filter(h => h.fecha === '2026-06-18')), t)
    if (delJueves) await expect(panel(page, '18 de junio').locator('[data-lluvia-del-dia]')).toContainText(delJueves)
    await expect(panel(page, '18 de junio')).not.toContainText(t.sinHorasAun)

    // Tampoco en escritorio.
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByRole('button', { name: /^miércoles, 17 de junio/ }).click()
    await expect(panel(page, '17 de junio').locator('[data-ciudad-del-tiempo]')).toHaveCount(0)
  })

  test('en Mes, el detalle usa las horas del día elegido y distingue sin lluvia, sin dato y sin horas', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await elegirVista(page, 'Mes')
    await page.getByRole('button', { name: /^miércoles, 17 de junio/ }).click()
    await expect(panel(page, '17 de junio').locator('[data-lluvia-del-dia]')).toHaveText(`· ${DOS_TRAMOS}`)
    await expect(panel(page, '17 de junio')).not.toContainText(t.sinHorasAun)

    await page.getByRole('button', { name: /^viernes, 19 de junio/ }).click()
    await expect(panel(page, '19 de junio').locator('[data-lluvia-estado]')).toHaveText(`· ${t.lluviaSinDato}`)
    await page.getByRole('button', { name: /^sábado, 20 de junio/ }).click()
    await expect(panel(page, '20 de junio').locator('[data-lluvia-estado]')).toHaveText(`· ${t.sinLluvia}`)
    // El quinto día está fuera de las horas: ahí sí faltan, y es lo único que lo dice.
    await page.getByRole('button', { name: /^domingo, 21 de junio/ }).click()
    await expect(panel(page, '21 de junio').locator('[data-lluvia-estado="sin-horas"]')).toHaveText(`· ${t.sinHorasAun}`)
  })

  test('en Día, la línea del tiempo dice los dos tramos y el eje los pinta separados', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await elegirVista(page, 'Día')
    await expect(page.locator('[data-linea-del-tiempo] [data-lluvia-del-dia]')).toHaveText(`· ${DOS_TRAMOS}`)
    await expect(page.locator('[data-banda-lluvia^="2026-06-17"]')).toHaveText(['8–9 h · 50 %', '17–19 h · 57 %'])
  })

  test('en la Agenda, solo el plan que cae en un tramo de lluvia dice «Posible lluvia»', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await elegirVista(page, 'Agenda')
    // Solo las visibles: el panel del día del mes sigue en el DOM, escondido, con sus propias filas.
    const fila = (titulo: string) => page.locator('main button:visible', { hasText: titulo }).first()
    // 18:30, dentro de la lluvia de 17 a 19: la probabilidad de esa hora, no la del día.
    await expect(fila('Reunión de vecinos').locator('[data-posible-lluvia]')).toHaveText(t.lluviaALaHora(57, '18:30'))
    // 10:30, entre los dos tramos: el día llueve, pero no a esa hora.
    await expect(fila('Pediatra de Cris').locator('[data-posible-lluvia]')).toHaveCount(0)
    // El viernes 19 tiene horas sin dato de lluvia: no hay tramo que atribuir.
    await expect(fila('Abuelos vienen a merendar').locator('[data-posible-lluvia]')).toHaveCount(0)
    // El domingo 21 llueve un 70 %, pero aún no tiene horas: con el porcentaje del día no se atribuye a un plan.
    await expect(fila('Compra grande online').locator('[data-posible-lluvia]')).toHaveCount(0)
    await expect(page.locator('[data-posible-lluvia]')).toHaveCount(1)
    // El título, la hora y de quién es se siguen leyendo enteros.
    await expect(fila('Reunión de vecinos')).toContainText('18:30')
    await expect(fila('Reunión de vecinos')).toContainText('Familia')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  for (const hora of ['09:40', '17:30']) {
    test(`a las ${hora}, la cabecera pegada de la Semana sigue a sus columnas y deja a mano las tareas y el tiempo`, async ({ page }) => {
      await preparar(page)
      await page.clock.setFixedTime(A_LAS(hora))
      await page.goto('/calendar')
      await expect(page.locator('[data-ahora]')).toBeVisible()
      await page.waitForTimeout(400)
      const pegada = page.locator('[data-columnas-pegadas]')

      /** Cuánto se separa el borde izquierdo de cada columna pegada del de su columna del eje. */
      const desalineado = () => page.evaluate(() => {
        const columnas = [...document.querySelectorAll<HTMLElement>('[data-eje] .snap-start')]
        const pegadas = [...document.querySelectorAll<HTMLElement>('[data-columna-pegada]')]
        return Math.max(...pegadas.map((p, i) => Math.abs(p.getBoundingClientRect().left - columnas[i].getBoundingClientRect().left)))
      })

      for (const bajar of [0, 500]) {
        await page.evaluate(y => window.scrollBy(0, y), bajar)
        await page.waitForTimeout(150)
        const tira = (await page.locator('[data-tira-semana]').boundingBox())!
        const cabecera = (await pegada.boundingBox())!
        expect(cabecera.y, `pegada bajo la tira (bajando ${bajar} px)`).toBeGreaterThanOrEqual(tira.y + tira.height - 1)
        expect(cabecera.y + cabecera.height, `y a la vista (bajando ${bajar} px)`).toBeLessThanOrEqual(240)
        expect(await desalineado(), 'cada día, encima de su columna').toBeLessThanOrEqual(1)
        // Las tareas del jueves y el tiempo de hoy, a un toque.
        await expect(pegada.getByRole('button', { name: /^Ver las 2 tareas del jueves, 18 de junio/ })).toBeInViewport()
        await expect(pegada.getByRole('button', { name: /^Elegir miércoles, 17 de junio y ver su tiempo/ })).toBeInViewport()
      }

      // Llevar el eje al final: la cabecera lo sigue.
      await page.locator('[data-tira-semana]').getByRole('button', { name: /^martes, 23 de junio/ }).click()
      await expect.poll(desalineado).toBeLessThanOrEqual(1)

      // Tocar un día en la cabecera lo elige y abre su tiempo entero.
      await pegada.getByRole('button', { name: /^Elegir domingo, 21 de junio y ver su tiempo/ }).click()
      const hoja = page.getByRole('dialog', { name: t.tituloDelDia('domingo 21') })
      await expect(hoja).not.toHaveAttribute('inert', '')
      await expect(hoja.locator('[data-lluvia-del-sheet]')).toContainText(t.sinHorasAun)
      await page.keyboard.press('Escape')
      await expect(page.locator('[data-tira-semana]').getByRole('button', { name: /^domingo, 21 de junio/ })).toHaveAttribute('aria-pressed', 'true')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    })

    test(`a las ${hora}, en Día la fecha y «Por horas» siguen a la vista al bajar, sin tapar la cabecera`, async ({ page }) => {
      await preparar(page)
      await page.clock.setFixedTime(A_LAS(hora))
      await page.goto('/calendar')
      await elegirVista(page, 'Día')
      await expect(page.locator('[data-ahora]')).toBeVisible()
      await page.waitForTimeout(400)
      for (const bajar of [0, 500]) {
        await page.evaluate(y => window.scrollBy(0, y), bajar)
        await page.waitForTimeout(150)
        const cabecera = (await page.locator('[data-cabecera-calendario]').boundingBox())!
        const linea = (await page.locator('[data-linea-del-tiempo]').boundingBox())!
        expect(linea.y, `la línea del tiempo, bajo la cabecera (bajando ${bajar} px)`).toBeGreaterThanOrEqual(cabecera.y + cabecera.height - 1)
        await expect(page.locator('[data-cabecera-calendario] h2')).toBeInViewport()
        await expect(page.getByRole('button', { name: t.porHoras })).toBeInViewport()
      }
    })
  }
})

test.describe('la lluvia y los planes de hoy, con la previsión de la demo', () => {
  // La demo del miércoles 17-06-2026: máxima 18, mínima 14 y lluvia de 16 a 19 al 57 %; la reunión de vecinos, a las
  // 18:30. Sin `CLAVE_TIEMPO_DE_EJEMPLO`: es la previsión de demo de siempre.
  const t = es.calendario.tiempo
  const LLUVIA = `${t.lluviaPosible(t.tramo(16, 19))} · ${t.hasta(57)}`

  async function preparar(page: Page, datos: Record<string, unknown> = {}, ciudad: string | null = 'Madrid') {
    await sembrarDemo(page, {
      families: [{ ...db.families[0], weather_city: ciudad, weather_lat: ciudad ? 40.42 : null, weather_lon: ciudad ? -3.7 : null }],
      ...datos,
    })
    await page.clock.setFixedTime(A_LAS('09:40'))
  }

  /** Una previsión de ejemplo para hoy: las horas con la lluvia que se diga, y el resto del día seco. */
  async function conLluvia(page: Page, lluviaDe: (hora: number) => number | null) {
    const dias = previsionDeDemo(new Date(2026, 5, 17))
    const horas = horasDeDemoDe(dias).map(h => h.fecha === '2026-06-17' ? { ...h, lluvia: lluviaDe(h.hora) } : h)
    const maxima = Math.max(...horas.filter(h => h.fecha === '2026-06-17').map(h => h.lluvia ?? 0))
    dias[0] = { ...dias[0], lluvia: maxima }
    await page.addInitScript(([clave, valor]) => localStorage.setItem(clave, valor), [CLAVE_TIEMPO_DE_EJEMPLO, JSON.stringify({ dias, horas })] as const)
  }

  const fila = (page: Page, titulo: string) => page.locator('main button:visible', { hasText: titulo }).first()

  test('Inicio: la ciudad, máxima y mínima, cuándo llueve hasta cuánto, y que coincide con la reunión de las 18:30', async ({ page }) => {
    await preparar(page)
    await page.goto('/home')
    const tiempo = page.locator('[data-ver-tiempo-de-hoy]')
    await expect(tiempo.locator('[data-ciudad-del-tiempo]')).toHaveText('Madrid')
    await expect(tiempo.locator('[data-temperaturas-de-hoy]')).toHaveText(`· ${t.maximaCorta(18)} · ${t.minimaCorta(14)}`)
    await expect(tiempo.locator('[data-lluvia-de-hoy]')).toHaveText(LLUVIA)
    await expect(tiempo.locator('[data-coincide-con-lluvia]')).toHaveText(`${t.coincideCon} Reunión de vecinos ${t.aLas('18:30')}`)
    // Lo mismo a oídas, y el `+` sigue arriba a la derecha, en la fila del saludo.
    await expect(tiempo).toHaveAttribute('aria-label', new RegExp(`${t.coincideCon} Reunión de vecinos ${t.aLas('18:30')}\\.`))
    const mas = (await page.getByRole('button', { name: 'Apuntar para hoy', exact: true }).boundingBox())!
    const fila1 = (await tiempo.boundingBox())!
    expect(fila1.y, 'el tiempo, en su propia fila bajo el `+`').toBeGreaterThanOrEqual(mas.y + mas.height - 1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('con dos planes en la lluvia, Inicio los cuenta y la agenda dice cuándo coincide cada uno', async ({ page }) => {
    // De 15:00 a 17:30: empieza en seco y la lluvia llega a las 16, así que se dice el trozo que cae en ella.
    await preparar(page, { events: [...db.events, event({ id: 'u-partido', title: 'Partido de Cris', start_at: '2026-06-17T15:00:00', end_at: '2026-06-17T17:30:00' })] })
    await page.goto('/home')
    await expect(page.locator('[data-coincide-con-lluvia]')).toHaveText(t.coincidenPlanes(2))
    await page.goto('/calendar')
    await elegirVista(page, 'Agenda')
    await expect(fila(page, 'Reunión de vecinos').locator('[data-posible-lluvia]')).toHaveText(t.lluviaALaHora(57, '18:30'))
    await expect(fila(page, 'Partido de Cris').locator('[data-posible-lluvia]')).toHaveText(t.lluviaEnLaFranja(t.tramo(16, 18), 57))
    await expect(fila(page, 'Pediatra de Cris').locator('[data-posible-lluvia]')).toHaveCount(0)
  })

  test('Semana en el móvil: «18° · 57 %» con el signo, sin quitarle sitio a las tareas, y al tocar el día, la mínima y los tramos', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    const hoy = page.locator('[data-columna-pegada="2026-06-17"]')
    await expect(hoy).toContainText('18°')
    await expect(hoy.locator('[data-lluvia-columna]')).toHaveText('· 57 %')
    const lluvia = (await hoy.locator('[data-lluvia-columna]').boundingBox())!
    const tareas = (await hoy.getByRole('button', { name: /^Ver las 2 tareas/ }).boundingBox())!
    expect(lluvia.x + lluvia.width, 'la lluvia no pisa la casilla de las tareas').toBeLessThanOrEqual(tareas.x)
    expect(tareas.width).toBeGreaterThanOrEqual(44)
    await hoy.getByRole('button', { name: /^Elegir miércoles, 17 de junio y ver su tiempo/ }).click()
    const hoja = page.getByRole('dialog', { name: t.tituloDeHoy })
    await expect(hoja.locator('[data-temperaturas]')).toHaveText(`${t.maxima(18)} · ${t.minima(14)}`)
    await expect(hoja.locator('[data-lluvia-del-sheet]')).toHaveText(LLUVIA)
  })

  test('lluvia que va y viene con porcentajes que cambian: el de la hora del plan, y los dos tramos en Inicio', async ({ page }) => {
    await preparar(page)
    await conLluvia(page, hora => hora === 8 ? 45 : hora === 17 ? 45 : hora === 18 ? 80 : 5)
    await page.goto('/home')
    await expect(page.locator('[data-lluvia-de-hoy]')).toHaveText(`${t.lluviaPosible(t.dosTramos(8, 9, 17, 19))} · ${t.hasta(80)}`)
    await page.goto('/calendar')
    await elegirVista(page, 'Agenda')
    // La reunión empieza a las 18:30, en la hora del 80 %: ese es el suyo, no el 45 de las 17.
    await expect(fila(page, 'Reunión de vecinos').locator('[data-posible-lluvia]')).toHaveText(t.lluviaALaHora(80, '18:30'))
  })

  test('un día sin lluvia no inventa avisos', async ({ page }) => {
    await preparar(page)
    await conLluvia(page, () => 5)
    await page.goto('/home')
    await expect(page.locator('[data-ver-tiempo-de-hoy]')).toBeVisible()
    await expect(page.locator('[data-lluvia-de-hoy]')).toHaveCount(0)
    await expect(page.locator('[data-coincide-con-lluvia]')).toHaveCount(0)
    await page.goto('/calendar')
    await expect(page.locator('[data-columna-pegada="2026-06-17"] [data-lluvia-columna]')).toHaveCount(0)
    await elegirVista(page, 'Agenda')
    await expect(page.locator('[data-posible-lluvia]')).toHaveCount(0)
  })

  test('sin ciudad no hay tiempo en ningún sitio, ni hueco', async ({ page }) => {
    await preparar(page, {}, null)
    await page.goto('/home')
    await expect(page.getByText('Buenos días')).toBeVisible()
    await expect(page.locator('[data-ver-tiempo-de-hoy]')).toHaveCount(0)
    await page.goto('/calendar')
    await expect(page.locator('[data-columna-pegada="2026-06-17"] [data-tiempo]')).toHaveCount(0)
    await elegirVista(page, 'Agenda')
    await expect(page.locator('[data-posible-lluvia]')).toHaveCount(0)
  })
})

test.describe('de Inicio al calendario, con el día elegido', () => {
  const casos = [
    { caso: 'en la misma semana', reloj: '2026-06-17T09:40:00', boton: /^sábado, 20 de junio/, enlace: 'Ver el sábado 20 en el calendario', fecha: '2026-06-20', titulo: 'Sáb, 20 jun' },
    { caso: 'con cambio de mes', reloj: '2026-06-28T09:40:00', boton: /^jueves, 2 de julio/, enlace: 'Ver el jueves 2 en el calendario', fecha: '2026-07-02', titulo: 'Jue, 2 jul' },
    { caso: 'con cambio de año', reloj: '2026-12-29T09:40:00', boton: /^viernes, 1 de enero/, enlace: 'Ver el viernes 1 en el calendario', fecha: '2027-01-01', titulo: 'Vie, 1 ene' },
  ]
  for (const { caso, reloj, boton, enlace, fecha, titulo } of casos) {
    test(`el enlace del detalle dice qué día abre y lo abre en Día (${caso}); el + lo propone y volver lo mantiene`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(reloj))
      await page.goto('/home')
      await page.getByRole('button', { name: boton }).click()
      const link = page.getByRole('link', { name: enlace })
      await expect(link).toHaveAttribute('href', `/calendar?dia=${fecha}`)
      await link.click()

      await expect(page).toHaveURL(new RegExp(`/calendar\\?dia=${fecha}$`))
      await expect(page.locator('header button[aria-haspopup="menu"]')).toHaveText(/Día/)
      await expect(page.locator('[data-cabecera-calendario] h2')).toHaveText(titulo)
      await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
      const alta = page.getByRole('dialog', { name: 'Apuntar en el calendario' })
      await expect(alta.locator('#event-date')).toHaveValue(fecha)
      await page.keyboard.press('Escape')
      await expect(alta).toHaveAttribute('inert', '')
      // Cerrar el sheet quita su entrada del historial con un `history.back()`, que llega después: se espera a
      // que se haya ido para que no deshaga la navegación de abajo (una persona no es tan rápida).
      await page.waitForFunction(() => !(history.state && 'farpiSheet' in history.state))

      // Volver a Inicio por la barra de navegación: el detalle sigue en ese día y no vuelve a hoy. Con
      // `dispatchEvent` porque en el servidor de desarrollo el indicador de Next tapa la esquina de Inicio.
      await page.getByRole('navigation').filter({ has: page.getByRole('button', { name: 'Más', exact: true }) }).getByRole('link', { name: 'Inicio' }).dispatchEvent('click')
      await expect(page).toHaveURL(/\/home$/)
      await expect(page.getByRole('link', { name: enlace })).toBeVisible()
    })
  }

  // 28-12-2026: el día tocado vive en `sessionStorage`, que sobrevive a una recarga, y recargar Inicio lo dejaba elegido.
  // **Sin `page.clock`**: el reloj falso sustituye `performance` y `getEntriesByType('navigation')` sale vacío, que es
  // justo lo que dice si la página se ha recargado. Los días salen de la fecha de hoy.
  test('recargar Inicio vuelve a hoy, y recargar el calendario no le quita a Inicio el día elegido', async ({ page }) => {
    const ahora = new Date()
    const otro = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 3)
    const nombre = (d: Date) => d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
    const iso = `${otro.getFullYear()}-${String(otro.getMonth() + 1).padStart(2, '0')}-${String(otro.getDate()).padStart(2, '0')}`

    await page.goto('/home')
    const semana = page.locator('#semana-de-inicio')
    const hoy = semana.getByRole('button', { name: new RegExp(`^${nombre(ahora)}`) })
    const elegido = semana.getByRole('button', { name: new RegExp(`^${nombre(otro)}`) })
    await elegido.click()
    await expect(elegido).toHaveAttribute('aria-pressed', 'true')

    await page.reload()
    await expect(hoy).toHaveAttribute('aria-pressed', 'true')
    await expect(elegido).toHaveAttribute('aria-pressed', 'false')

    // Elegido otra vez, al calendario por el enlace, se recarga allí y se vuelve por la barra: sigue elegido.
    await elegido.click()
    await page.getByRole('link', { name: `Ver el ${otro.toLocaleDateString('es-ES', { weekday: 'long' })} ${otro.getDate()} en el calendario` }).click()
    await expect(page).toHaveURL(new RegExp(`/calendar\\?dia=${iso}$`))
    await page.reload()
    await expect(page.locator('[data-cabecera-calendario]')).toBeVisible()
    await page.getByRole('navigation').filter({ has: page.getByRole('button', { name: 'Más', exact: true }) }).getByRole('link', { name: 'Inicio' }).dispatchEvent('click')
    await expect(page).toHaveURL(/\/home$/)
    await expect(elegido).toHaveAttribute('aria-pressed', 'true')
  })

  test('la entrada normal al calendario sigue abriendo la Semana, y «Ver calendario» de hoy también', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('09:40'))
    await page.goto('/home')
    await page.getByRole('link', { name: 'Ver calendario' }).first().click()
    await expect(page).toHaveURL(/\/calendar$/)
    await expect(page.locator('header button[aria-haspopup="menu"]')).toHaveText(/Semana/)
  })

  test('una fecha que no existe en la URL abre el calendario como siempre', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('09:40'))
    await page.goto('/calendar?dia=2026-02-30')
    await expect(page.locator('header button[aria-haspopup="menu"]')).toHaveText(/Semana/)
  })
})

test.describe('un día solo con tareas', () => {
  test('en Día, sus tareas van enteras encima del eje y las franjas siguen libres para apuntar', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('09:40'))
    await page.goto('/calendar?dia=2026-06-18')
    const solas = page.locator('[data-tareas-del-dia-solas]')
    await expect(solas).toContainText('Llamar al seguro del coche')
    await expect(solas).toContainText('Poner una lavadora')
    // Antes del eje, y sin repetirse como «2 tareas» en la franja de arriba.
    const arriba = (await solas.boundingBox())!
    const eje = (await page.locator('[data-eje]').boundingBox())!
    expect(arriba.y + arriba.height).toBeLessThanOrEqual(eje.y + 1)
    await expect(page.locator('[data-eje] [data-ver-tareas]')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Apuntar algo el 18 de junio a las 10:00' })).toBeVisible()

    // Un día con planes con hora deja las tareas en su sitio de siempre.
    await page.getByRole('button', { name: 'Día anterior' }).click()
    await expect(page.locator('[data-tareas-del-dia-solas]')).toHaveCount(0)
  })
})
