import { test, expect, type Locator, type Page } from '@playwright/test'
import { CLAVE_DEMO, sembrarDemo } from './demo'
import { elegirVista } from './vistas'
import { event } from './unit/fixtures'
import type { Event } from '../src/types'

// El día elegido, dicho y respetado (27-12-2026), en dos recorridos del móvil:
//
// 1. **Entrar en la Agenda.** La página conservaba el desplazamiento de la vista anterior: en Semana el eje baja
//    hasta la hora actual, y al pasar a Agenda la lista empezaba varios días más tarde (el domingo 27 aparecía
//    primero el miércoles 30). Ahora, con hoy elegido se abre arriba del todo, y con otro día, ese día queda al
//    principio de la pantalla, bajo la cabecera; si no tiene nada, una fila lo dice y debajo sigue lo siguiente.
// 2. **Apuntar desde Inicio.** El `+` de la tarjeta apunta para hoy y lo dice a la vista («Apuntar para hoy»), y el
//    detalle del día elegido en «Esta semana» tiene su propia acción («Añadir al martes 29»), que abre el plan con
//    esa fecha.

const DOMINGO = new Date('2026-12-27T21:15:00')

const plan = (id: string, title: string, inicio: string, extra: Partial<Event> = {}) =>
  event({ id, title, start_at: inicio, end_at: inicio.replace(/T(\d\d)/, (_, h) => `T${String(Number(h) + 1).padStart(2, '0')}`), ...extra })

/**
 * Hoy con un plan, nada el martes 29 ni el sábado 2, y una lista larga detrás: para que el día elegido pueda
 * quedar arriba del todo hace falta lista por debajo. Sin tareas: las de la semilla son de junio y se arrastrarían a hoy.
 */
const EVENTOS: Event[] = [
  plan('p-hoy', 'Película en familia', '2026-12-27T22:00:00'),
  plan('p-28', 'Dentista de Cris', '2026-12-28T10:00:00', { child_id: '1' }),
  plan('p-30', 'Revisión del coche', '2026-12-30T18:00:00', { member_id: 'm1' }),
  plan('p-31', 'Cena de Nochevieja', '2026-12-31T21:00:00'),
  plan('p-1', 'Comida de Año Nuevo', '2027-01-01T14:00:00'),
  ...[3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 18, 20, 22, 25, 27, 29].map(d =>
    plan(`p-ene-${d}`, d === 4 ? 'Vuelta al cole' : `Plan del ${d} de enero`, `2027-01-${String(d).padStart(2, '0')}T17:00:00`)),
]

async function preparar(page: Page, ahora = DOMINGO, eventos = EVENTOS) {
  await sembrarDemo(page, { events: eventos, tasks: [] })
  await page.clock.setFixedTime(ahora)
}

/** La lista de la Agenda: la rejilla del mes sigue en el DOM, oculta, y repite los títulos. */
const lista = (page: Page) => page.locator('section[aria-label="Agenda"]')
const desplazamiento = (page: Page) => page.evaluate(() => window.scrollY)
const arriba = (loc: Locator) => loc.evaluate(el => el.getBoundingClientRect().top)
const sinDesbordar = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

/** El peor caso del informe: la Semana bajada hasta las últimas horas del día. */
async function bajarHastaElFinal(page: Page) {
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await expect.poll(() => desplazamiento(page)).toBeGreaterThan(400)
}

/**
 * La fila del día queda **al principio de la zona visible**: por debajo de la cabecera fija (56 px) y a un
 * respiro de ella. Con el rótulo de su tramo encima si es la primera, que mide unos 24 px más.
 */
async function alPrincipio(page: Page, fecha: string) {
  const fila = page.locator(`#dia-${fecha}`)
  await expect(fila).toBeVisible()
  const y = await arriba(fila)
  expect(y, 'no la tapa la cabecera').toBeGreaterThanOrEqual(56)
  expect(y, 'al principio de la pantalla').toBeLessThanOrEqual(56 + 8 + 32)
  return fila
}

test.describe('entrar en la Agenda con el día elegido, a 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('con hoy elegido se abre arriba: la cabecera, el +, el buscador y «Hoy», aunque la Semana estuviera abajo', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await expect(page.locator('header button[aria-haspopup="menu"]')).toHaveText(/Semana/)
    await bajarHastaElFinal(page)

    await elegirVista(page, 'Agenda')
    await expect.poll(() => desplazamiento(page)).toBe(0)
    await expect(page.locator('header button[aria-haspopup="menu"]')).toBeInViewport()
    await expect(page.locator('[data-cabecera-calendario]').getByRole('button', { name: 'Apuntar algo' })).toBeInViewport()
    await expect(page.getByLabel('Buscar en el calendario')).toBeInViewport()
    await expect(page.getByRole('heading', { name: 'Hoy', exact: true })).toBeInViewport()
    await expect(lista(page).getByText('Película en familia')).toBeInViewport()
    // Con hoy elegido no hay fila de «día sin nada».
    await expect(page.locator('[data-dia-sin-nada]')).toHaveCount(0)
  })

  test('con el martes 29, sin nada, una fila lo dice al principio y debajo sigue el miércoles 30', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await page.getByRole('button', { name: /^martes, 29 de diciembre/ }).click()
    await bajarHastaElFinal(page)

    await elegirVista(page, 'Agenda')
    const fila = await alPrincipio(page, '2026-12-29')
    await expect(fila.locator('[data-dia-sin-nada]')).toHaveText('No hay planes ni tareas para este día.')
    await expect(page.locator('#dia-2026-12-30')).toBeInViewport()
    await expect(lista(page).getByText('Revisión del coche')).toBeInViewport()
    // El ancla de la lista no se mueve: lo de antes sigue ahí, más arriba.
    await expect(page.locator('#dia-2026-12-27')).toHaveCount(1)
    await expect(page.locator('[data-dia-sin-nada]')).toHaveCount(1)
    expect(await sinDesbordar(page)).toBe(true)
  })

  test('desde «Ver todo lo que viene» del mes, el miércoles 30 queda al principio, con su plan', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await elegirVista(page, 'Mes')
    await page.locator('main').getByRole('button', { name: /^miércoles, 30 de diciembre/ }).click()
    await page.getByRole('button', { name: 'Ver todo lo que viene' }).click()

    await expect(page.locator('header button[aria-haspopup="menu"]')).toHaveText(/Agenda/)
    const fila = await alPrincipio(page, '2026-12-30')
    await expect(fila.getByText('Revisión del coche')).toBeInViewport()
    await expect(page.locator('[data-dia-sin-nada]')).toHaveCount(0)
  })

  test('cambio de mes y de año desde la Semana: el sábado 2 de enero, sin nada, en la lista del mes de enero', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await page.getByRole('button', { name: /^sábado, 2 de enero/ }).click()
    await bajarHastaElFinal(page)

    await elegirVista(page, 'Agenda')
    await expect(page.locator('[data-cabecera-calendario] h2')).toHaveText('Ene 2027')
    const fila = await alPrincipio(page, '2027-01-02')
    await expect(fila.locator('[data-dia-sin-nada]')).toBeVisible()
    await expect(page.locator('#dia-2027-01-03')).toBeInViewport()
  })

  test('cambio de mes y de año desde el Mes: el lunes 4 de enero, con «Vuelta al cole»', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await elegirVista(page, 'Mes')
    await page.getByRole('button', { name: 'Mes siguiente' }).click()
    await page.locator('main').getByRole('button', { name: /^lunes, 4 de enero/ }).click()
    await page.getByRole('button', { name: 'Ver todo lo que viene' }).click()

    const fila = await alPrincipio(page, '2027-01-04')
    await expect(fila.getByText('Vuelta al cole')).toBeInViewport()
  })

  test('volver a entrar vuelve a colocarla, y buscando se abre arriba con los resultados', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await page.getByRole('button', { name: /^martes, 29 de diciembre/ }).click()
    await elegirVista(page, 'Agenda')
    await alPrincipio(page, '2026-12-29')

    // Se baja por la lista, se va a Semana y se vuelve: otra vez en el martes, no donde se dejó.
    await bajarHastaElFinal(page)
    await elegirVista(page, 'Semana')
    await bajarHastaElFinal(page)
    await elegirVista(page, 'Agenda')
    await alPrincipio(page, '2026-12-29')

    // Una búsqueda en curso manda: se abre arriba, con los resultados a la vista.
    await page.getByLabel('Buscar en el calendario').fill('coche')
    await expect(page.getByRole('heading', { name: '1 resultado en todo el calendario' })).toBeVisible()
    await elegirVista(page, 'Semana')
    await bajarHastaElFinal(page)
    await elegirVista(page, 'Agenda')
    await expect.poll(() => desplazamiento(page)).toBe(0)
    await expect(page.getByRole('heading', { name: '1 resultado en todo el calendario' })).toBeInViewport()
    await expect(page.locator('[data-resultado]').getByText('Revisión del coche')).toBeInViewport()
  })
})

test.describe('entrar en la Agenda, en escritorio a 1440 px', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('no hay vista Agenda: la lista de al lado del mes no gana filas ni mueve la página al elegir un día', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await expect(page.getByRole('button', { name: 'Agenda', exact: true })).toHaveCount(0)
    await page.locator('main').getByRole('button', { name: /^martes, 29 de diciembre/ }).click()
    await expect(page.locator('[data-dia-sin-nada]')).toHaveCount(0)
    expect(await desplazamiento(page)).toBe(0)
    expect(await sinDesbordar(page)).toBe(true)
  })
})

/** La celda de un día de «Esta semana» en Inicio. */
const diaDeLaSemana = (page: Page, nombre: RegExp) =>
  page.locator('#semana-de-inicio').getByRole('button', { name: nombre })

/** El evento que ha quedado guardado en la demo con ese título. */
const guardado = (page: Page, titulo: string) => page.evaluate(([clave, t]) => {
  const datos = JSON.parse(localStorage.getItem(clave) ?? '{}') as { events?: { title: string; start_at: string }[] }
  return datos.events?.find(e => e.title === t)?.start_at ?? null
}, [CLAVE_DEMO, titulo] as const)

const casosInicio = [
  { caso: 'en la misma semana', reloj: '2026-12-27T10:00:00', dia: /^martes, 29 de diciembre/, accion: 'Añadir al martes 29', aviso: 'Se apunta el martes 29 de diciembre', fecha: '2026-12-29' },
  { caso: 'con cambio de mes', reloj: '2026-06-28T10:00:00', dia: /^jueves, 2 de julio/, accion: 'Añadir al jueves 2', aviso: 'Se apunta el jueves 2 de julio', fecha: '2026-07-02' },
  { caso: 'con cambio de año', reloj: '2026-12-29T10:00:00', dia: /^viernes, 1 de enero/, accion: 'Añadir al viernes 1', aviso: 'Se apunta el viernes 1 de enero', fecha: '2027-01-01' },
]

for (const ancho of [390, 1440]) {
  test.describe(`Inicio: apuntar para hoy o para el día elegido, a ${ancho} px`, () => {
    test.use(ancho === 390
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1440, height: 900 } })

    for (const { caso, reloj, dia, accion, aviso, fecha } of casosInicio) {
      test(`«${accion}» abre el plan en ese día, y el aviso, la fecha y lo guardado coinciden (${caso})`, async ({ page }) => {
        await preparar(page, new Date(reloj))
        await page.goto('/home')
        await diaDeLaSemana(page, dia).click()

        const anadir = page.getByRole('button', { name: accion, exact: true })
        await expect(anadir).toBeVisible()
        // El de arriba sigue siendo para hoy, y lo dice.
        const paraHoy = page.getByRole('button', { name: 'Apuntar para hoy', exact: true })
        await expect(paraHoy).toBeVisible()
        await expect(paraHoy).toContainText('Apuntar para hoy')
        for (const boton of [anadir, paraHoy]) {
          const caja = (await boton.boundingBox())!
          expect(caja.width, 'ancho de un toque').toBeGreaterThanOrEqual(44)
          expect(caja.height, 'alto de un toque').toBeGreaterThanOrEqual(44)
        }
        expect(await sinDesbordar(page)).toBe(true)

        await anadir.click()
        const hoja = page.getByRole('dialog', { name: 'Apuntar en el calendario' })
        await expect(hoja).toBeVisible()
        await expect(hoja.locator('[data-fecha-destino]')).toContainText(aviso)
        await expect(hoja.locator('[data-fecha-destino]')).toContainText('Cambiar el día')
        await expect(hoja.locator('#event-date')).toHaveValue(fecha)
        // «Cambiar el día» lleva al campo de la fecha.
        await hoja.locator('[data-fecha-destino]').click()
        await expect(hoja.locator('#event-date')).toBeFocused()

        await hoja.locator('#event-title').fill('Cena con los abuelos')
        await hoja.getByRole('button', { name: 'Apuntar', exact: true }).click()
        await expect(hoja).toHaveAttribute('inert', '')
        await expect.poll(() => guardado(page, 'Cena con los abuelos')).toMatch(new RegExp(`^${fecha}T`))

        // Al cerrar, el día sigue elegido y su detalle ya tiene el plan.
        await expect(diaDeLaSemana(page, dia)).toHaveAttribute('aria-pressed', 'true')
        await expect(page.locator('#semana-de-inicio section[aria-label^="Qué hay el"]').getByText('Cena con los abuelos')).toBeVisible()
        await expect(page.getByRole('button', { name: accion, exact: true })).toBeVisible()
      })
    }

    test('el + de arriba apunta para hoy; con hoy elegido en la semana no hay segunda acción', async ({ page }) => {
      await preparar(page, new Date('2026-12-27T10:00:00'))
      await page.goto('/home')
      // Por defecto el detalle es hoy (28-12-2026): no hay segunda acción, la de arriba ya es para hoy.
      await expect(diaDeLaSemana(page, /^domingo, 27 de diciembre/)).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('[data-apuntar-en-el-dia]')).toHaveCount(0)
      // Con mañana elegido, la acción es para el lunes 28; volver a hoy la quita.
      await diaDeLaSemana(page, /^lunes, 28 de diciembre/).click()
      await expect(page.getByRole('button', { name: 'Añadir al lunes 28', exact: true })).toBeVisible()
      await diaDeLaSemana(page, /^domingo, 27 de diciembre/).click()
      await expect(page.locator('[data-apuntar-en-el-dia]')).toHaveCount(0)

      await page.getByRole('button', { name: 'Apuntar para hoy', exact: true }).click()
      const menu = page.getByRole('dialog', { name: '¿Qué quieres apuntar?' })
      // El menú: un plan o una tarea (la compra salió el 28-12-2026).
      await expect(menu.getByRole('button').filter({ hasText: /\S/ })).toHaveText(['Un plan', 'Una tarea'])
      await menu.getByRole('button', { name: 'Un plan' }).click()
      const hoja = page.getByRole('dialog', { name: 'Apuntar en el calendario' })
      await expect(hoja.locator('[data-fecha-destino]')).toContainText('Se apunta el domingo 27 de diciembre')
      await expect(hoja.locator('#event-date')).toHaveValue('2026-12-27')
      await page.keyboard.press('Escape')
      await expect(hoja).toHaveAttribute('inert', '')

      // Tras el + de hoy, el de la semana sigue abriendo su día y no hoy (cada uno arranca con su fecha).
      await diaDeLaSemana(page, /^martes, 29 de diciembre/).click()
      await page.getByRole('button', { name: 'Añadir al martes 29', exact: true }).click()
      await expect(hoja.locator('#event-date')).toHaveValue('2026-12-29')
    })
  })
}
