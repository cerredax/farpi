import { test, expect, type Page } from '@playwright/test'
import { elegirVista } from './vistas'

// La semana del móvil (23-12-2026): es la vista de partida y **arranca en el día que se
// mira**, hoy al abrir, no en el lunes. Lo que ya pasó no ocupa columna y un domingo no
// enseña un solo día. Escritorio no cambia (de lunes a domingo, y abre en Mes):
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
  await expect(page.locator('main button[aria-haspopup="menu"]')).toHaveText(/Semana/)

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
