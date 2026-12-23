import { test, expect, type Page } from '@playwright/test'
import { elegirVista } from './vistas'
import { db } from '../src/lib/store/db'
import { estadoDelTiempo, previsionDeDemo } from '../src/lib/tiempo'
import { es } from '../src/lib/i18n/es'

// El tiempo del calendario, de punta a punta en modo demo (23-12-2026). En demo no
// se sale a la red: el tiempo es `previsionDeDemo`, el mismo para la misma fecha, y
// el test calcula lo que debe ver con esa misma función. La mitad que habla con
// Open-Meteo se prueba en `e2e/unit/tiempo.spec.ts` con un `fetch` simulado.
//
// A 390 px, que es el ancho que vigila la casa (`e2e/movil.spec.ts`).

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

const CLAVE = 'farpi_store_v1'
/** El miércoles 17 de junio: la semana de móvil arranca hoy (del 17 al 23), sin los días pasados (15 y 16). */
const HOY = new Date('2026-06-17T14:00:00')
const PREVISION = previsionDeDemo(new Date(2026, 5, 17))
const DE_HOY = PREVISION[0]
const ESTADO_DE_HOY = es.calendario.tiempo.estados[estadoDelTiempo(DE_HOY.codigo)!.estado]

/** La familia de demo con la ciudad ya elegida, sin pasar por Ajustes. No pisa lo que haya (un `reload` conserva el estado). */
async function conCiudad(page: Page, rol: 'admin' | 'member' = 'admin') {
  const familia = { ...db.families[0], weather_city: 'Madrid', weather_lat: 40.42, weather_lon: -3.7 }
  const miembros = db.members.map(m => (m.user_id === 'u1' ? { ...m, role: rol } : m))
  await page.addInitScript(([clave, f, m]) => {
    if (!localStorage.getItem(clave)) localStorage.setItem(clave, JSON.stringify({ _v: 20, families: [f], members: m }))
  }, [CLAVE, familia, miembros] as const)
}

async function sinDesbordar(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
}

test('sin ciudad, el calendario no enseña tiempo en ninguna vista', async ({ page }) => {
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  await expect(page.getByRole('heading', { level: 3 }).first()).toBeVisible()
  await expect(page.locator('[data-tiempo]')).toHaveCount(0)
  for (const vista of ['Agenda', 'Día', 'Semana'] as const) {
    await elegirVista(page, vista)
    await expect(page.locator('[data-tiempo]')).toHaveCount(0)
  }
})

test('elegir la ciudad en Ajustes la guarda, y el calendario enseña el tiempo', async ({ page }) => {
  await page.clock.setFixedTime(HOY)
  await page.goto('/settings?seccion=casa')

  await expect(page.getByRole('heading', { name: 'Tiempo', level: 3 })).toBeVisible()
  await expect(page.getByText('Sin ciudad: el calendario no enseña el tiempo.')).toBeVisible()

  await page.getByRole('searchbox', { name: 'Ciudad' }).fill('mad')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  const madrid = page.getByRole('button', { name: /^Madrid\s+Provincia de Madrid, España$/ })
  await expect(madrid).toBeVisible()
  await madrid.click()

  // Guardada: el buscador se cierra y sale la ciudad con sus dos botones.
  await expect(page.getByText('Madrid', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cambiar ciudad' })).toBeVisible()
  await expect(page.getByRole('searchbox', { name: 'Ciudad' })).toHaveCount(0)
  const guardada = () => page.evaluate(clave => {
    const f = JSON.parse(localStorage.getItem(clave) ?? '{}').families?.[0]
    return f && [f.weather_city, f.weather_lat, f.weather_lon]
  }, CLAVE)
  expect(await guardada()).toEqual(['Madrid', 40.42, -3.7])

  // Sobrevive a recargar, y el calendario ya la usa.
  await page.reload()
  await expect(page.getByRole('button', { name: 'Cambiar ciudad' })).toBeVisible()
  await page.goto('/calendar')
  const chip = page.locator(`[data-tiempo="${DE_HOY.fecha}"]`)
  await expect(chip.first()).toBeVisible()
  await expect(chip.first()).toHaveAttribute('aria-label', es.calendario.tiempo.etiqueta(ESTADO_DE_HOY, DE_HOY.max, DE_HOY.min, DE_HOY.lluvia))
})

test('quitar la ciudad deja el calendario sin tiempo', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  await expect(page.locator('[data-tiempo]').first()).toBeVisible()

  await page.goto('/settings?seccion=casa')
  await page.getByRole('button', { name: 'Quitar ciudad' }).click()
  await expect(page.getByText('Sin ciudad: el calendario no enseña el tiempo.')).toBeVisible()
  expect(await page.evaluate(clave => JSON.parse(localStorage.getItem(clave) ?? '{}').families?.[0]?.weather_city, CLAVE)).toBeNull()

  await page.goto('/calendar')
  await expect(page.getByRole('heading', { level: 3 }).first()).toBeVisible()
  await expect(page.locator('[data-tiempo]')).toHaveCount(0)
})

test('buscar algo que no existe lo dice, y un texto de una letra no se envía', async ({ page }) => {
  await page.goto('/settings?seccion=casa')
  const campo = page.getByRole('searchbox', { name: 'Ciudad' })
  await campo.fill('zzzz')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page.getByText('No encontramos esa ciudad. Prueba con otro nombre.')).toBeVisible()
  await campo.fill('m')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  // El `minLength` del campo habla antes que nadie: no hay petición ni cambio.
  expect(await campo.evaluate((el: HTMLInputElement) => el.validity.tooShort)).toBe(true)
})

test('el día de hoy dice el tiempo con palabras, y sin desbordar', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  // Vista Mes, con hoy elegido: el panel del día.
  await elegirVista(page, 'Mes')
  const panel = page.locator('section').filter({ has: page.locator(`[data-tiempo="${DE_HOY.fecha}"]`) }).first()
  await expect(panel).toContainText(ESTADO_DE_HOY)
  await expect(panel).toContainText(`${DE_HOY.max}°/${DE_HOY.min}°`)
  await sinDesbordar(page)
})

test('en la agenda, la fecha de cada día con algo lleva su chip corto', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  await elegirVista(page, 'Agenda')
  const chips = page.locator('li time [data-tiempo]')
  await expect.poll(() => chips.count()).toBeGreaterThan(0)
  // Corto: el dibujo y la máxima, sin la mínima (la columna de la fecha mide 44 px).
  const primero = chips.first()
  const fecha = (await primero.getAttribute('data-tiempo'))!
  const dia = PREVISION.find(d => d.fecha === fecha)!
  await expect(primero).toContainText(`${dia.max}°`)
  await expect(primero).not.toContainText('/')
  // Y cabe en su columna: ni se sale de ella ni empuja la página.
  const columna = await primero.locator('xpath=ancestor::time').boundingBox()
  const caja = await primero.boundingBox()
  expect(caja!.x).toBeGreaterThanOrEqual(columna!.x - 0.5)
  expect(caja!.x + caja!.width).toBeLessThanOrEqual(columna!.x + columna!.width + 0.5)
  await sinDesbordar(page)
})

test('en la semana de móvil, que abre en hoy, los siete días llevan su chip', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  // Es la vista de partida del móvil: no hay que elegirla.
  const chips = page.locator('[data-eje] [data-tiempo]')
  // Del miércoles 17 al martes 23. Lunes 15 y martes 16 ya pasaron y ni tienen columna.
  await expect(chips).toHaveCount(7)
  await expect(chips.first()).toHaveAttribute('data-tiempo', DE_HOY.fecha)
  await expect(page.locator('[data-eje] [data-tiempo="2026-06-15"]')).toHaveCount(0)
  await expect(page.locator('[data-eje] [data-tiempo="2026-06-16"]')).toHaveCount(0)
  await expect(page.locator(`[data-eje] [data-tiempo="${DE_HOY.fecha}"]`)).toContainText(`${DE_HOY.max}°/${DE_HOY.min}°`)
  await sinDesbordar(page)
})

// El tiempo se mira de pasada, con el móvil a un brazo: a 11 px y en gris apagado no se
// veía. Se fija el tamaño y que las temperaturas vayan en tinta, para que un retoque
// de estilos no lo vuelva a encoger sin que salte nada.
test('el tiempo se lee de un vistazo: dibujo grande y temperaturas en tinta', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  const tamano = (l: ReturnType<Page['locator']>) => l.evaluate(el => parseFloat(getComputedStyle(el).fontSize))
  const GRIS_APAGADO = 'rgb(110, 104, 97)'

  // Semana: el dibujo, la máxima y la mínima apilados bajo el número del día.
  const semana = page.locator(`[data-eje] [data-tiempo="${DE_HOY.fecha}"]`)
  expect(await tamano(semana.locator('span').first())).toBeGreaterThanOrEqual(22)
  const maxima = semana.locator('span').nth(1)
  expect(await tamano(maxima)).toBeGreaterThanOrEqual(14)
  await expect(maxima).not.toHaveCSS('color', GRIS_APAGADO)
  await sinDesbordar(page)

  // Agenda: la columna de la fecha mide 44 px, así que el dibujo se queda en 20.
  await elegirVista(page, 'Agenda')
  const agenda = page.locator('li time [data-tiempo]').first()
  expect(await tamano(agenda.locator('span').first())).toBeGreaterThanOrEqual(20)
  const temperatura = agenda.locator('span').nth(1)
  expect(await tamano(temperatura)).toBeGreaterThanOrEqual(12)
  await expect(temperatura).not.toHaveCSS('color', GRIS_APAGADO)
  await sinDesbordar(page)
})

test('en la vista Día, el tiempo va en su línea y con palabras', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  await elegirVista(page, 'Día')
  const chip = page.locator('[data-eje] [data-tiempo]')
  await expect(chip).toHaveCount(1)
  await expect(chip).toContainText(ESTADO_DE_HOY)
  await sinDesbordar(page)
})

test('la semana que cruza el final de la previsión solo lleva chip en los días que entran', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  await expect(page.locator('[data-eje] [data-tiempo]')).toHaveCount(7)
  // Dos semanas después (del 1 al 7 de julio): la previsión acaba el 2, así que solo el 1 y el 2.
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Semana siguiente' }).click()
  await expect(page.locator('[data-eje] [data-tiempo]')).toHaveCount(2)
  await expect(page.locator('[data-eje] [data-tiempo="2026-07-02"]')).toHaveCount(1)
  // Cuatro semanas después (del 15 al 21 de julio): ni un día.
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Semana siguiente' }).click()
  await expect(page.locator('[data-eje]')).toBeVisible()
  await expect(page.locator('[data-eje] [data-tiempo]')).toHaveCount(0)
})

test('Ajustes: la tarjeta cabe a 390 px y sus controles miden 44 px', async ({ page }) => {
  await conCiudad(page)
  await page.goto('/settings?seccion=casa')
  await page.getByRole('button', { name: 'Cambiar ciudad' }).click()
  await page.getByRole('searchbox', { name: 'Ciudad' }).fill('bar')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Barcelona/ })).toBeVisible()

  const tarjeta = page.locator('div').filter({ has: page.getByRole('heading', { name: 'Tiempo', level: 3 }) }).last()
  const controles = tarjeta.locator('button, input')
  const n = await controles.count()
  expect(n).toBeGreaterThanOrEqual(4)
  for (let i = 0; i < n; i++) {
    const caja = await controles.nth(i).boundingBox()
    expect(caja!.height, `control ${i}`).toBeGreaterThanOrEqual(43.5)
    expect(caja!.width, `control ${i}`).toBeGreaterThanOrEqual(43.5)
  }
  await sinDesbordar(page)
})

test('quien no es administrador ve la ciudad, pero no la puede cambiar', async ({ page }) => {
  await conCiudad(page, 'member')
  await page.goto('/settings?seccion=casa')
  await expect(page.getByText('Madrid', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cambiar ciudad' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Quitar ciudad' })).toHaveCount(0)
  await expect(page.getByRole('searchbox', { name: 'Ciudad' })).toHaveCount(0)
  await expect(page.getByText('La ciudad del tiempo la decide un administrador')).toBeVisible()
})
