import { test, expect, type Page } from '@playwright/test'
import { elegirVista } from './vistas'
import { sembrarDemo } from './demo'
import { db } from '../src/lib/store/db'

// La semana del móvil (23-12-2026): es la vista de partida y **arranca en el día que se
// mira**, hoy al abrir, no en el lunes. Lo que ya pasó no ocupa columna y un domingo no
// enseña un solo día. Escritorio hace lo mismo (24-12-2026), aunque abre en Mes:
// `e2e/escritorio.spec.ts` lo vigila.
//
// A 390 px, que es el ancho que vigila la casa (`e2e/movil.spec.ts`).

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

const MIERCOLES = new Date('2026-06-17T14:00:00')
const DOMINGO = new Date('2026-06-21T14:00:00')

/**
 * Los días que pinta el eje, en orden y sin repetir, leídos de los botones de cada franja
 * («Apuntar algo el 17 de junio a las 07:00»): hay uno por hora y por día, así que no
 * hace falta que haya eventos ni ciudad para saber qué columnas hay.
 */
async function diasDeLaSemana(page: Page): Promise<string[]> {
  await expect(page.locator('[data-eje]')).toBeVisible()
  const etiquetas = await page
    .locator('[data-eje] button[aria-label^="Apuntar algo el"]')
    .evaluateAll(botones => botones.map(b => b.getAttribute('aria-label') ?? ''))
  const dias: string[] = []
  for (const etiqueta of etiquetas) {
    const dia = /^Apuntar algo el (\d+ de [a-zé]+)/.exec(etiqueta)?.[1]
    if (dia && !dias.includes(dia)) dias.push(dia)
  }
  return dias
}

const titulo = (page: Page) => page.locator('main').getByRole('heading', { level: 2 }).first()
const botonHoy = (page: Page) => page.getByRole('button', { name: 'Hoy', exact: true })

test('el móvil abre en Semana y la semana arranca hoy, sin los días pasados', async ({ page }) => {
  await page.clock.setFixedTime(MIERCOLES)
  await page.goto('/calendar')
  await expect(page.locator('header button[aria-haspopup="menu"]')).toHaveText(/Semana/)

  // Siete días, del miércoles 17 al martes 23. El lunes 15 y el martes 16 no están.
  expect(await diasDeLaSemana(page)).toEqual([
    '17 de junio', '18 de junio', '19 de junio', '20 de junio', '21 de junio', '22 de junio', '23 de junio',
  ])
  await expect(titulo(page)).toHaveText('17 – 23 jun')
  // Ya está en hoy: no hace falta el botón de volver.
  await expect(botonHoy(page)).toHaveCount(0)
  // Y hoy es la primera columna, pegada al canal de las horas (sin nada desplazado).
  const eje = page.locator('[data-eje]')
  expect(await eje.evaluate(el => el.scrollLeft)).toBeLessThanOrEqual(1)
})

// El selector de vista va en la cabecera de la app, a la derecha de «Calendario» (24-12-2026), y no en la fila del mes:
// ahí le quitaba ~90 px al título. Se vigila que siga fuera de la fila del mes y que el título quepa con «Hoy» puesto.
test('el selector de vista está en la cabecera de la app y no en la fila del mes', async ({ page }) => {
  await page.clock.setFixedTime(MIERCOLES)
  await page.goto('/calendar')
  const selector = page.locator('header button[aria-haspopup="menu"]')
  await expect(selector).toHaveText(/Semana/)
  await expect(page.locator('main button[aria-haspopup="menu"]')).toHaveCount(0)
  const cab = await page.evaluate(() => {
    const r = (e: Element | null) => e!.getBoundingClientRect()
    return {
      titulo: r(document.querySelector('header h1')),
      boton: r(document.querySelector('header button[aria-haspopup="menu"]')),
    }
  })
  expect(cab.boton.left, 'a la derecha del título de la pantalla').toBeGreaterThan(cab.titulo.right)
  expect(cab.boton.right, 'dentro de la pantalla').toBeLessThanOrEqual(390 + 22)
  expect(cab.boton.height, 'táctil').toBeGreaterThanOrEqual(44)

  // Con «Hoy» puesto, el título del mes se lee entero (antes salía recortado).
  await page.getByRole('button', { name: 'Semana siguiente' }).click()
  await expect(botonHoy(page)).toBeVisible()
  const h2 = titulo(page)
  await expect(h2).toHaveText('24 – 30 jun')
  expect(await h2.evaluate(e => e.scrollWidth <= e.clientWidth), 'el título cabe sin recortarse').toBe(true)

  // Y sigue funcionando: se elige otra vista desde la cabecera.
  await selector.click()
  await page.getByRole('menuitemradio', { name: 'Mes', exact: true }).click()
  await expect(selector).toHaveText(/Mes/)
})

test('un domingo la semana sigue teniendo siete días: empieza ese domingo', async ({ page }) => {
  await page.clock.setFixedTime(DOMINGO)
  await page.goto('/calendar')
  const dias = await diasDeLaSemana(page)
  expect(dias).toHaveLength(7)
  expect(dias[0]).toBe('21 de junio')
  expect(dias[6]).toBe('27 de junio')
})

test('las flechas pasan de siete en siete, y «Hoy» vuelve a empezar hoy', async ({ page }) => {
  await page.clock.setFixedTime(MIERCOLES)
  await page.goto('/calendar')
  await expect(titulo(page)).toHaveText('17 – 23 jun')

  await page.getByRole('button', { name: 'Semana siguiente' }).click()
  await expect(titulo(page)).toHaveText('24 – 30 jun')
  expect((await diasDeLaSemana(page))[0]).toBe('24 de junio')
  await expect(botonHoy(page)).toBeVisible()

  // Lo ya pasado sigue pudiéndose mirar: solo es que no es lo que se enseña al abrir.
  await page.getByRole('button', { name: 'Semana anterior' }).click()
  await page.getByRole('button', { name: 'Semana anterior' }).click()
  await expect(titulo(page)).toHaveText('10 – 16 jun')

  await botonHoy(page).click()
  await expect(titulo(page)).toHaveText('17 – 23 jun')
  expect((await diasDeLaSemana(page))[0]).toBe('17 de junio')
  await expect(botonHoy(page)).toHaveCount(0)
})

test('«Hoy» recoloca la semana en hoy aunque hoy ya estuviera dentro de los siete', async ({ page }) => {
  await page.clock.setFixedTime(MIERCOLES)
  await page.goto('/calendar')
  // Se elige el lunes 15 en el mes: la semana pasa a ser del 15 al 21, y hoy (17) cae dentro.
  await elegirVista(page, 'Mes')
  await page.getByRole('button', { name: /, 15 de junio,/ }).click()
  await elegirVista(page, 'Semana')
  expect((await diasDeLaSemana(page))[0]).toBe('15 de junio')
  await expect(botonHoy(page)).toBeVisible()

  await botonHoy(page).click()
  expect((await diasDeLaSemana(page))[0]).toBe('17 de junio')
  await expect(titulo(page)).toHaveText('17 – 23 jun')
  await expect(botonHoy(page)).toHaveCount(0)
})

test('al volver a Semana desde el mes, arranca en el día que se eligió', async ({ page }) => {
  await page.clock.setFixedTime(MIERCOLES)
  await page.goto('/calendar')
  await elegirVista(page, 'Mes')
  await page.getByRole('button', { name: /, 24 de junio,/ }).click()

  await elegirVista(page, 'Semana')
  expect((await diasDeLaSemana(page))[0]).toBe('24 de junio')
  await expect(titulo(page)).toHaveText('24 – 30 jun')

  // Con hoy elegido (el día de partida) vuelve a empezar hoy.
  await elegirVista(page, 'Mes')
  await page.getByRole('button', { name: /, 17 de junio,/ }).click()
  await elegirVista(page, 'Semana')
  expect((await diasDeLaSemana(page))[0]).toBe('17 de junio')
})

test('apuntar un plan fuera de los siete días lleva la semana hasta él', async ({ page }) => {
  await page.clock.setFixedTime(MIERCOLES)
  await page.goto('/calendar')
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  await page.locator('#event-title').fill('Excursión')
  await page.locator('#event-date').fill('2026-07-10')
  await page.getByRole('button', { name: 'Apuntar', exact: true }).click()

  // No se queda mirando una semana donde el plan no sale: la semana arranca en su día.
  await expect(page.getByRole('dialog', { name: 'Apuntar en el calendario' })).toHaveAttribute('inert', '')
  expect((await diasDeLaSemana(page))[0]).toBe('10 de julio')
  await expect(page.locator('[data-eje]').getByRole('button', { name: /Excursión/ })).toBeVisible()
})

test('un plan de dentro de la semana no la mueve', async ({ page }) => {
  await page.clock.setFixedTime(MIERCOLES)
  await page.goto('/calendar')
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  await page.locator('#event-title').fill('Cine')
  await page.locator('#event-date').fill('2026-06-20')
  await page.getByRole('button', { name: 'Apuntar', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Apuntar en el calendario' })).toHaveAttribute('inert', '')

  // Sigue empezando hoy: el sábado 20 está dentro de los siete.
  expect((await diasDeLaSemana(page))[0]).toBe('17 de junio')
  await expect(titulo(page)).toHaveText('17 – 23 jun')
})

test('pulsar una franja de otro día no corre la semana, y las franjas miden 44 px', async ({ page }) => {
  await page.clock.setFixedTime(MIERCOLES)
  await page.goto('/calendar')
  const franja = page.getByRole('button', { name: 'Apuntar algo el 19 de junio a las 10:00' })
  const caja = await franja.boundingBox()
  // Cada franja es un botón: en el móvil ninguno baja de 44 px (`e2e/movil.spec.ts`).
  expect(caja!.height).toBeGreaterThanOrEqual(43.5)
  await franja.scrollIntoViewIfNeeded()
  await franja.click({ position: { x: 20, y: 10 } })
  await expect(page.getByRole('dialog', { name: 'Apuntar en el calendario' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Apuntar en el calendario' })).toHaveAttribute('inert', '')

  // La semana sigue siendo la misma: tocar el viernes no la hace empezar el viernes.
  expect((await diasDeLaSemana(page))[0]).toBe('17 de junio')
  await expect(titulo(page)).toHaveText('17 – 23 jun')
})

// La tira de los siete días (27-12-2026): a 390 px el eje enseña tres columnas **enteras** y la
// tira dice cuáles son y lleva a cualquiera. Ninguna columna queda a medias bajo el canal.
const tira = (page: Page) => page.locator('[data-tira-semana]')

/** El borde izquierdo de cada columna visible, contado desde el borde derecho del canal de las horas. */
async function bordesDeLasColumnas(page: Page) {
  return page.locator('[data-eje]').evaluate(eje => {
    const canal = eje.querySelector('.sticky')!.getBoundingClientRect()
    const caja = eje.getBoundingClientRect()
    const columnas = [...eje.querySelectorAll<HTMLElement>('.snap-start')].map(c => c.getBoundingClientRect())
    return {
      desplazado: eje.scrollLeft,
      ancho: columnas[0].width,
      // Las que asoman a la derecha del canal, con cuánto de su ancho se ve.
      asoman: columnas
        .filter(c => c.right > canal.right + 0.5 && c.left < caja.right - 0.5)
        .map(c => ({ izquierda: c.left - canal.right, visible: Math.min(c.right, caja.right) - Math.max(c.left, canal.right) })),
    }
  })
}

test('la tira de la semana marca los tres días a la vista y lleva a cualquiera, sin columnas cortadas', async ({ page }) => {
  await page.clock.setFixedTime(MIERCOLES)
  await page.goto('/calendar')
  await expect(tira(page)).toBeVisible()

  const botones = tira(page).getByRole('button')
  await expect(botones).toHaveCount(7)
  for (const caja of await botones.evaluateAll(bs => bs.map(b => b.getBoundingClientRect()))) {
    expect(caja.height, 'cada día es táctil').toBeGreaterThanOrEqual(44)
    expect(caja.width, 'cada día es táctil').toBeGreaterThanOrEqual(44)
  }
  // Al abrir: del 17 al 19, que son las tres columnas que se ven enteras.
  const aLaVista = () => tira(page).locator('[data-a-la-vista]').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label')))
  await expect.poll(aLaVista).toEqual(['miércoles, 17 de junio, a la vista', 'jueves, 18 de junio, a la vista', 'viernes, 19 de junio, a la vista'])
  let m = await bordesDeLasColumnas(page)
  expect(m.asoman, 'tres columnas, enteras').toHaveLength(3)
  for (const c of m.asoman) expect(c.visible).toBeCloseTo(m.ancho, 0)

  // Tocar el martes 23 lleva al final: se ven los tres últimos.
  await tira(page).getByRole('button', { name: /martes, 23 de junio/ }).click()
  await expect.poll(aLaVista).toEqual(['domingo, 21 de junio, a la vista', 'lunes, 22 de junio, a la vista', 'martes, 23 de junio, a la vista'])
  m = await bordesDeLasColumnas(page)
  expect(m.asoman[0].izquierda, 'la primera empieza justo después del canal').toBeCloseTo(0, 0)

  // Soltar el eje a media columna lo ajusta a una entera: ningún día queda a medias bajo las horas.
  await page.locator('[data-eje]').evaluate(eje => { eje.scrollLeft = 160 })
  await expect.poll(async () => {
    const { desplazado, ancho } = await bordesDeLasColumnas(page)
    return Math.abs(desplazado - Math.round(desplazado / ancho) * ancho) < 1
  }).toBe(true)
  m = await bordesDeLasColumnas(page)
  expect(m.asoman[0].izquierda).toBeCloseTo(0, 0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

// **En un móvil estrecho, tres días y no dos** (28-12-2026): con el mínimo de 110 px por columna, por debajo de
// 388 px de pantalla cabían dos (un Android de 360 o 384, un iPhone de 375). En el móvil el mínimo es 96.
for (const ancho of [360, 375]) {
  test(`a ${ancho} px se ven tres días enteros, y la cabecera de cada uno cabe con su tiempo`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 780 })
    await sembrarDemo(page, { families: [{ ...db.families[0], weather_city: 'Madrid', weather_lat: 40.42, weather_lon: -3.7 }] })
    await page.clock.setFixedTime(MIERCOLES)
    await page.goto('/calendar')
    await expect(tira(page)).toBeVisible()
    const aLaVista = () => tira(page).locator('[data-a-la-vista]').count()
    await expect.poll(aLaVista).toBe(3)
    const m = await bordesDeLasColumnas(page)
    expect(m.asoman, 'tres columnas, enteras').toHaveLength(3)
    for (const c of m.asoman) expect(c.visible).toBeCloseTo(m.ancho, 0)
    expect(m.ancho, 'ninguna por debajo del mínimo del móvil').toBeGreaterThanOrEqual(96)

    // La cabecera pegada de cada día a la vista: el día y su tiempo no se salen de la columna, y lo que se toca mide 44.
    await expect(page.locator('[data-columna-pegada="2026-06-17"] [data-tiempo]')).toBeVisible()
    const columnas = await page.locator('[data-columna-pegada]').evaluateAll(cs => cs.slice(0, 3).map(c => ({
      seSale: c.scrollWidth > c.clientWidth + 1,
      botones: [...c.querySelectorAll('button')].map(b => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height) }),
    })))
    for (const c of columnas) {
      expect(c.seSale, 'el contenido cabe en su columna').toBe(false)
      for (const lado of c.botones) expect(lado, 'cada botón mide 44').toBeGreaterThanOrEqual(44)
    }

    // En los días con tareas, el tiempo no pisa la casilla de las tareas, ni con un «100 %»: el botón del día
    // deja ~40 px y «19° · 💧58 %» mide ~60, así que el tiempo entra en el botón de las tareas, cuyo icono va
    // pegado a su borde derecho.
    const conTareas = page.locator('[data-columna-pegada]').filter({ has: page.locator('[data-ver-tareas]') }).first()
    await expect(conTareas.locator('[data-lluvia-columna]')).toBeVisible()
    const holgura = await conTareas.evaluate(c => {
      const lluvia = c.querySelector('[data-lluvia-columna]')!
      lluvia.lastChild!.textContent = '100 %'
      const tiempo = c.querySelector('[data-tiempo]')!.getBoundingClientRect()
      const icono = c.querySelector('[data-ver-tareas] span span')!.getBoundingClientRect()
      return icono.left - tiempo.right
    })
    expect(holgura, 'el tiempo acaba antes del icono de las tareas').toBeGreaterThan(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}

test('la vista Día y una pantalla donde caben los siete días no llevan tira', async ({ page }) => {
  await page.clock.setFixedTime(MIERCOLES)
  await page.goto('/calendar')
  await expect(tira(page)).toBeVisible()
  await elegirVista(page, 'Día')
  await expect(page.locator('[data-eje]')).toBeVisible()
  await expect(tira(page)).toHaveCount(0)

  // A 1023 px, un píxel por debajo de escritorio, caben las siete columnas: no hay nada que recorrer.
  await page.setViewportSize({ width: 1023, height: 900 })
  await elegirVista(page, 'Semana')
  await expect(page.locator('[data-eje] .snap-start')).toHaveCount(7)
  await expect(tira(page)).toHaveCount(0)
  expect(await page.locator('[data-eje]').evaluate(eje => eje.scrollWidth <= eje.clientWidth + 1)).toBe(true)
})
