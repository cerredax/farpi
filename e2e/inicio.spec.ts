import { test, expect, type Page } from '@playwright/test'
import { db } from '../src/lib/store/db'
import { estadoDelTiempo, horasDeDemo, previsionDeDemo, ventanaDeLluvia } from '../src/lib/tiempo'
import { es } from '../src/lib/i18n/es'
import { event } from './unit/fixtures'

// Inicio de punta a punta en modo demo (23-12-2026): la cabecera de la tarjeta (el
// tiempo, lo siguiente y el `+`), que «Mañana» suba de noche, los tres bloques de hoy
// en columnas en escritorio, la compra a la vista y apuntar desde el `+`.
//
// El reloj es siempre el miércoles 17 de junio de 2026, que es el día en que está
// sembrada la demo: a las 14:00 el pediatra de las 10:30 ya pasó y la reunión de
// vecinos (18:30) es el siguiente plan.

const CLAVE = 'farpi_store_v1'
const HOY = '2026-06-17'
const A_LAS = (hora: string) => new Date(`${HOY}T${hora}:00`)
const DE_HOY = previsionDeDemo(new Date(2026, 5, 17))[0]
const VENTANA = ventanaDeLluvia(horasDeDemo(DE_HOY))!

/** Siembra lo que se pida sin pisar lo que ya haya: un `reload` conserva el estado. */
async function sembrar(page: Page, datos: Record<string, unknown>) {
  await page.addInitScript(([clave, d]) => {
    if (!localStorage.getItem(clave as string)) localStorage.setItem(clave as string, JSON.stringify({ _v: 20, ...(d as object) }))
  }, [CLAVE, datos] as const)
}

const conCiudad = () => ({
  families: [{ ...db.families[0], weather_city: 'Madrid', weather_lat: 40.42, weather_lon: -3.7 }],
})

const sinDesbordar = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)

const cuantoQuedaGuardado = (page: Page, tabla: string) =>
  page.evaluate(([clave, t]) => JSON.parse(localStorage.getItem(clave) ?? '{}')[t] ?? [], [CLAVE, tabla] as const)

/** La línea de «Siguiente» de la cabecera de la tarjeta. */
const lineaSiguiente = (page: Page) => page.locator('main p').filter({ hasText: /^(Siguiente|Ahora)/ })

test.describe('en el móvil (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('la cabecera dice el tiempo de hoy y cuánto falta para el siguiente plan', async ({ page }) => {
    await sembrar(page, conCiudad())
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')

    const tiempo = page.locator(`[data-tiempo="${HOY}"]`)
    await expect(tiempo).toBeVisible()
    await expect(tiempo).toContainText(`${DE_HOY.max}°/${DE_HOY.min}°`)
    await expect(tiempo).toContainText(es.calendario.tiempo.lluviaEntre(VENTANA.desde, VENTANA.hasta))
    // El dibujo no va solo: el estado se dice con palabras para quien no lo ve.
    const estado = es.calendario.tiempo.estados[estadoDelTiempo(DE_HOY.codigo)!.estado]
    await expect(tiempo).toHaveAttribute('aria-label', new RegExp(`^${estado}`))

    // En el móvil solo dice cuánto falta: el plan está resaltado justo debajo, y con
    // el título entero la línea no cabía junto al `+` («Reuni…»).
    const linea = lineaSiguiente(page)
    await expect(linea).toContainText('Siguiente')
    await expect(linea).toContainText('en 4 h 30 min')
    await expect(linea.getByText('Reunión de vecinos')).toBeHidden()
    expect(await sinDesbordar(page)).toBe(true)
  })

  test('sin ciudad no hay tiempo, y sin planes por delante no hay «Siguiente»', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('21:00'))
    await page.goto('/home')
    await expect(page.getByText('Buenas noches')).toBeVisible()
    await expect(page.locator('[data-tiempo]')).toHaveCount(0)
    await expect(lineaSiguiente(page)).toHaveCount(0)
    // El `+` sigue ahí: apuntar algo no depende de nada de lo anterior.
    await expect(page.getByRole('button', { name: 'Apuntar algo', exact: true })).toBeVisible()
  })

  test('un plan en curso no tiene cuenta atrás: dice «Ahora» y cuál es', async ({ page }) => {
    // Con hora de fin: sin ella, un plan cuenta como pasado en cuanto empieza.
    const enCurso = event({ id: 'en-curso', title: 'Taller de cerámica', start_at: `${HOY}T18:00:00`, end_at: `${HOY}T19:30:00` })
    await sembrar(page, { events: [...db.events, enCurso] })
    await page.clock.setFixedTime(A_LAS('18:45'))
    await page.goto('/home')
    const linea = lineaSiguiente(page)
    await expect(linea).toContainText('Ahora')
    // El título se lee entero también en el móvil: no hay cuenta atrás que lo sustituya.
    await expect(linea.getByText('Taller de cerámica')).toBeVisible()
    await expect(linea).toContainText('18:00')
    await expect(linea).not.toContainText(' en ')
  })

  test.describe('«Mañana» sube de noche', () => {
    const manana = event({ id: 'manana-demo', title: 'Dentista de Javi', start_at: '2026-06-18T09:00:00' })
    const alto = (page: Page, nombre: string | RegExp) =>
      page.getByRole('heading', { name: nombre, exact: typeof nombre === 'string' }).evaluate(h => h.getBoundingClientRect().top)

    test('a las 14:00 está en su sitio, debajo de la compra y las tareas', async ({ page }) => {
      await sembrar(page, { events: [...db.events, manana] })
      await page.clock.setFixedTime(A_LAS('14:00'))
      await page.goto('/home')
      await expect(page.getByRole('heading', { name: 'Mañana', exact: true })).toHaveCount(1)
      expect(await alto(page, 'Mañana')).toBeGreaterThan(await alto(page, /Listas de casa/))
    })

    test('a las 21:00 sube justo debajo de la tarjeta del día y no se repite', async ({ page }) => {
      await sembrar(page, { events: [...db.events, manana] })
      await page.clock.setFixedTime(A_LAS('21:00'))
      await page.goto('/home')
      await expect(page.getByRole('heading', { name: 'Mañana', exact: true })).toHaveCount(1)
      expect(await alto(page, 'Mañana')).toBeLessThan(await alto(page, /Listas de casa/))
      // Lo demás de «lo que viene» se queda abajo, donde estaba.
      await expect(page.getByRole('heading', { name: 'Próximos días', exact: true })).toHaveCount(1)
      expect(await alto(page, 'Próximos días')).toBeGreaterThan(await alto(page, /Listas de casa/))
    })

    test('a las 19:30 sube porque ya no queda ningún plan, aunque no sea de noche', async ({ page }) => {
      // La reunión de las 18:30 dura 45 minutos y a esa hora ya ha terminado.
      await sembrar(page, { events: [...db.events, manana] })
      await page.clock.setFixedTime(A_LAS('19:30'))
      await page.goto('/home')
      await expect(page.getByText('Buenas tardes')).toBeVisible()
      expect(await alto(page, 'Mañana')).toBeLessThan(await alto(page, /Listas de casa/))
    })
  })

  test('la compra se ve sin desplegar, con su pliegue, y lo que se marca se va', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    const seccion = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Listas de casa' }) })

    // La cesta principal es la que más falta —Compra—, la misma a la que apunta el `+`.
    await expect(seccion.getByRole('heading', { name: 'Compra', exact: true })).toBeVisible()
    await expect(seccion.getByRole('button', { name: 'Apuntar algo en Compra' })).toBeVisible()
    for (const texto of ['Fruta y verdura', 'Café y leche', 'Detergente']) {
      await expect(seccion.getByText(texto)).toBeVisible()
    }
    await expect(seccion.getByText('Papel de cocina')).toHaveCount(0)

    // El pliegue dice cuántas más hay y en qué otras listas.
    const pliegue = seccion.locator('[aria-expanded]')
    await expect(pliegue).toContainText('Y 10 más')
    await expect(pliegue).toContainText('Farmacia')
    await expect(pliegue).not.toContainText('Compra')

    // Marcar sin abrir nada: la fila se va y la cuenta sigue siendo de lo que no se ve.
    await seccion.getByRole('button', { name: 'Ya tenéis "Detergente", quitar de lo que falta' }).click()
    await expect(seccion.getByText('Detergente')).toHaveCount(0)
    await expect(pliegue).toContainText('Y 10 más')

    // Abierto, todo está una sola vez: lo de la vista no se repite encima de lo de las listas.
    await pliegue.click()
    await expect(seccion.getByText('Papel de cocina')).toBeVisible()
    await expect(seccion.getByText('Fruta y verdura')).toHaveCount(1)
    await expect(pliegue).toHaveAttribute('aria-expanded', 'true')
    expect(await sinDesbordar(page)).toBe(true)
  })

  test('si todo cabe a la vista y no hay otras listas, no hay pliegue', async ({ page }) => {
    const pendientes = db.listItems.filter(i => i.list_id === 'l1' && !i.completed).slice(0, 2)
    await sembrar(page, { listItems: pendientes })
    await page.goto('/home')
    const seccion = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Listas de casa' }) })
    await expect(seccion.getByText(pendientes[0].text)).toBeVisible()
    await expect(seccion.locator('[aria-expanded]')).toHaveCount(0)
  })

  test.describe('el `+` de la tarjeta', () => {
    const abrirMenu = async (page: Page) => {
      await page.getByRole('button', { name: 'Apuntar algo', exact: true }).click()
      const menu = page.getByRole('dialog', { name: '¿Qué quieres apuntar?' })
      await expect(menu).toBeVisible()
      return menu
    }

    test('ofrece un plan, una tarea y algo de la compra', async ({ page }) => {
      await page.goto('/home')
      const menu = await abrirMenu(page)
      await expect(menu.getByRole('button', { name: 'Un plan' })).toBeVisible()
      await expect(menu.getByRole('button', { name: 'Una tarea' })).toBeVisible()
      await expect(menu.getByRole('button', { name: 'Algo en Compra' })).toBeVisible()
    })

    test('un plan apuntado desde aquí sale en la tarjeta, es el siguiente y se guarda', async ({ page }) => {
      await page.clock.setFixedTime(A_LAS('14:00'))
      await page.goto('/home')
      const menu = await abrirMenu(page)
      await menu.getByRole('button', { name: 'Un plan' }).click()

      // El menú se cierra y se abre el formulario del calendario, sin salir de Inicio.
      await expect(menu).toHaveAttribute('inert', '')
      await expect(page.getByRole('dialog', { name: 'Apuntar en el calendario' })).toBeVisible()
      await page.locator('#event-title').fill('Dentista')
      await page.locator('#event-start').fill('17:15')
      await page.locator('button[type="submit"][form="event-form"]').click()

      await expect(page.getByRole('button', { name: /Próximo plan: Dentista/ })).toBeVisible()
      await expect(lineaSiguiente(page)).toContainText('en 3 h 15 min')
      await expect(page).toHaveURL(/\/home$/)
      const eventos = await cuantoQuedaGuardado(page, 'events') as { title: string }[]
      expect(eventos.some(e => e.title === 'Dentista')).toBe(true)
    })

    test('una tarea apuntada desde aquí para hoy sale en «Tareas de hoy» y se guarda', async ({ page }) => {
      await page.clock.setFixedTime(A_LAS('14:00'))
      await page.goto('/home')
      const menu = await abrirMenu(page)
      await menu.getByRole('button', { name: 'Una tarea' }).click()

      await expect(page.getByRole('dialog', { name: 'Nueva tarea' })).toBeVisible()
      await page.locator('#task-title').fill('Llevar el coche al taller')
      await page.locator('#task-due').fill(HOY)
      await page.getByRole('button', { name: 'Crear tarea' }).click()

      await expect(page.getByRole('button', { name: 'Marcar "Llevar el coche al taller" como completada' })).toBeVisible()
      const tareas = await cuantoQuedaGuardado(page, 'tasks') as { title: string }[]
      expect(tareas.some(t => t.title === 'Llevar el coche al taller')).toBe(true)
    })

    test('algo para la compra va a la cesta de la vista y suma al pliegue', async ({ page }) => {
      await page.goto('/home')
      const seccion = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Listas de casa' }) })
      await expect(seccion.locator('[aria-expanded]')).toContainText('Y 10 más')

      const menu = await abrirMenu(page)
      await menu.getByRole('button', { name: 'Algo en Compra' }).click()
      await expect(page.getByRole('dialog', { name: 'Añadir a Compra' })).toBeVisible()
      await page.locator('#item-text').fill('Pilas AAA')
      await page.locator('button[type="submit"][form="item-form"]').click()

      // Cae al final de la cesta, fuera de las tres de la vista: lo dice el pliegue.
      await expect(seccion.locator('[aria-expanded]')).toContainText('Y 11 más')
      const cosas = await cuantoQuedaGuardado(page, 'listItems') as { text: string; list_id: string }[]
      expect(cosas.find(c => c.text === 'Pilas AAA')?.list_id).toBe('l1')
    })

    test('sin ninguna lista creada no se ofrece lo de la compra', async ({ page }) => {
      await sembrar(page, { lists: [], listItems: [] })
      await page.goto('/home')
      const menu = await abrirMenu(page)
      await expect(menu.getByRole('button', { name: 'Un plan' })).toBeVisible()
      await expect(menu.getByRole('button', { name: 'Una tarea' })).toBeVisible()
      await expect(menu.getByRole('button', { name: /^Algo en/ })).toHaveCount(0)
    })
  })

  test('un día con solo un cumpleaños no deja una caja vacía en la tarjeta', async ({ page }) => {
    const cumple = event({ id: 'cumple-hoy', title: 'Nico del cole', kind: 'cumple', all_day: true, start_at: `${HOY}T00:00:00` })
    await sembrar(page, { events: [cumple], tasks: [], mealPlans: [] })
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    await expect(page.getByText('Hoy es el cumple de Nico del cole')).toBeVisible()
    // La superficie que reúne planes, tareas y comidas se apaga sola cuando no tiene nada.
    await expect(page.locator('.empty\\:hidden')).toBeHidden()
  })
})

test.describe('en escritorio', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  const cajas = (page: Page, nombres: string[]) =>
    Promise.all(nombres.map(n => page.getByRole('heading', { name: n, exact: true }).evaluate(h => {
      const r = h.getBoundingClientRect()
      return { x: r.x, y: r.y, caja: h.parentElement!.parentElement }
    })))

  test('planes, tareas y comidas van en tres columnas dentro de una sola superficie', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    const rotulos = ['Planes de hoy', 'Tareas de hoy', 'Comidas']
    for (const r of rotulos) await expect(page.getByRole('heading', { name: r, exact: true })).toBeVisible()

    const [planes, tareas, comidas] = await cajas(page, rotulos)
    // A la misma altura y de izquierda a derecha.
    expect(Math.abs(planes.y - tareas.y)).toBeLessThan(2)
    expect(Math.abs(tareas.y - comidas.y)).toBeLessThan(2)
    expect(planes.x).toBeLessThan(tareas.x)
    expect(tareas.x).toBeLessThan(comidas.x)

    // Una sola superficie: los tres cuelgan del mismo recuadro.
    const mismoRecuadro = await page.evaluate(() => {
      const padre = (t: string) => [...document.querySelectorAll('h2')].find(h => h.textContent === t)!.parentElement!.parentElement
      return padre('Planes de hoy') === padre('Tareas de hoy') && padre('Tareas de hoy') === padre('Comidas')
    })
    expect(mismoRecuadro).toBe(true)
    expect(await sinDesbordar(page)).toBe(true)
  })

  test('el `+` y la cabecera dicen el tiempo y el siguiente plan enteros', async ({ page }) => {
    await sembrar(page, conCiudad())
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    await expect(page.locator(`[data-tiempo="${HOY}"]`)).toBeVisible()
    // Con sitio de sobra, se lee entero: el título y la hora, no solo lo que falta.
    const linea = lineaSiguiente(page)
    await expect(linea.getByText('Reunión de vecinos')).toBeVisible()
    await expect(linea).toContainText('18:30')
    await expect(linea).toContainText('en 4 h 30 min')
    await expect(page.getByRole('button', { name: 'Apuntar algo', exact: true })).toBeVisible()
  })

  test('el menú de apuntar se abre como modal centrado en escritorio', async ({ page }) => {
    await page.goto('/home')
    await page.getByRole('button', { name: 'Apuntar algo', exact: true }).click()
    const menu = page.getByRole('dialog', { name: '¿Qué quieres apuntar?' })
    await expect(menu).toBeVisible()
    await menu.getByRole('button', { name: 'Una tarea' }).click()
    await expect(page.getByRole('dialog', { name: 'Nueva tarea' })).toBeVisible()
  })
})

test.describe('en escritorio, un píxel por debajo del corte (1023 px)', () => {
  test.use({ viewport: { width: 1023, height: 900 } })

  test('los bloques de hoy siguen apilados, igual que en el móvil', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    const medir = (n: string) => page.getByRole('heading', { name: n, exact: true }).evaluate(h => {
      const r = h.getBoundingClientRect()
      return { x: r.x, y: r.y }
    })
    const tareas = await medir('Tareas de hoy')
    const comidas = await medir('Comidas')
    expect(Math.abs(tareas.x - comidas.x)).toBeLessThan(2)
    expect(comidas.y).toBeGreaterThan(tareas.y)
    // «Planes de hoy» solo lo oye quien escucha, igual que en el móvil.
    const planes = await page.getByRole('heading', { name: 'Planes de hoy', exact: true }).boundingBox()
    expect(planes!.width).toBeLessThanOrEqual(1)
    expect(await sinDesbordar(page)).toBe(true)
  })
})
