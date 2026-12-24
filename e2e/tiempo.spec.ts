import { test, expect, type Page } from '@playwright/test'
import { elegirVista } from './vistas'
import { db } from '../src/lib/store/db'
import { estadoDelTiempo, horasDeDemo, LLUVIA_QUE_SE_DICE, previsionDeDemo, ventanaDeLluvia } from '../src/lib/tiempo'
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
/** Hoy llueve de 16 a 19 (el demo lo hace en los días de lluvia): hay ventana que decir. */
const HORAS_DE_HOY = horasDeDemo(DE_HOY)
const LLUVIA_DE_HOY = ventanaDeLluvia(HORAS_DE_HOY)!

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
  await expect(chip.first()).toHaveAttribute('aria-label', es.calendario.tiempo.etiqueta(ESTADO_DE_HOY, DE_HOY.max, DE_HOY.min, DE_HOY.lluvia, LLUVIA_DE_HOY))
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
  // Corto: el dibujo y la máxima, sin la mínima y **en una sola fila** (la columna de la fecha mide 44 px).
  const primero = chips.first()
  const fecha = (await primero.getAttribute('data-tiempo'))!
  const dia = PREVISION.find(d => d.fecha === fecha)!
  await expect(primero).toContainText(`${dia.max}°`)
  await expect(primero).not.toContainText('/')
  // La fila (~47 px) es más ancha que la columna (44): se sale ~2 px por cada lado, que caen en los 8 px de aire
  // que la rodean. Se vigila que no pase de 3 (y que la columna no engorde: estrecharía los títulos de la agenda,
  // que `e2e/movil.spec.ts` mide) y que no empuje la página.
  const columna = await primero.locator('xpath=ancestor::time').boundingBox()
  const caja = await primero.boundingBox()
  expect(caja!.x).toBeGreaterThanOrEqual(columna!.x - 3)
  expect(caja!.x + caja!.width).toBeLessThanOrEqual(columna!.x + columna!.width + 3)
  expect(columna!.width).toBeCloseTo(44, 0)

  // Una sola fila: el dibujo y la máxima se solapan en vertical y el dibujo va primero; el chip mide lo que un
  // dibujo (20 px), no dos líneas.
  const piezas = await primero.evaluate(el => {
    const [dibujo, maxima] = [...el.children].map(c => c.getBoundingClientRect())
    return {
      mismaFila: dibujo.top < maxima.bottom && maxima.top < dibujo.bottom,
      dibujoAntes: dibujo.right <= maxima.left + 0.5,
      alto: el.getBoundingClientRect().height,
    }
  })
  expect(piezas.mismaFila, 'el dibujo y la máxima van en la misma fila').toBe(true)
  expect(piezas.dibujoAntes, 'y el dibujo va delante').toBe(true)
  expect(piezas.alto, 'una fila, no dos').toBeLessThan(30)

  // **La fecha son dos filas, no tres** (24-12-2026): `17 MIÉ` —el número y el día de la semana juntos— y debajo el
  // tiempo. Una fila de un solo evento no crece por ella (46 px, eran ~59), y el día más ancho cabe en la columna.
  const filas = await primero.evaluate(el => {
    const time = el.closest('time')!
    const [numero, dia] = [...time.querySelector('div')!.children] as HTMLElement[]
    const [n, d, c] = [numero, dia, el].map(x => x.getBoundingClientRect())
    const fila = time.querySelector('div')!
    // El día de la semana más ancho de cada idioma, escrito en la propia fila.
    const ancho = (texto: string) => { dia.textContent = texto; return fila.getBoundingClientRect().width }
    return {
      mismaFila: n.top < d.bottom && d.top < n.bottom,
      numeroAntes: n.right <= d.left + 0.5,
      tiempoDebajo: c.top >= Math.max(n.bottom, d.bottom) - 0.5,
      alto: time.getBoundingClientRect().height,
      anchos: ['dom', 'lun', 'mar', 'wed', 'mon'].map(ancho),
    }
  })
  expect(filas.mismaFila, 'el número y el día de la semana van en la misma fila').toBe(true)
  expect(filas.numeroAntes, 'el número delante').toBe(true)
  expect(filas.tiempoDebajo, 'el tiempo, debajo de los dos').toBe(true)
  expect(filas.alto, 'la fecha mide dos filas').toBeLessThanOrEqual(50)
  for (const ancho of filas.anchos) expect(ancho, 'la fila de la fecha cabe en la columna (con ~1 px de aire por lado)').toBeLessThanOrEqual(47)

  // Con frío sigue lejos de tocar nada: `-5°` (un signo más) se sale menos que `14°` y `-10°` ~4 px por cada lado,
  // aún dentro de los 8 px de aire (mide el hueco que queda hasta el borde de la fila y hasta los eventos).
  const frio = await primero.evaluate(el => {
    const columna = el.closest('time')!.getBoundingClientRect()
    const sobra = (texto: string) => {
      el.children[1].textContent = texto
      const c = el.getBoundingClientRect()
      return Math.max(columna.left - c.left, c.right - columna.right)
    }
    return { cinco: sobra('-5°'), diez: sobra('-10°') }
  })
  expect(frio.cinco, 'con -5° se sale poco').toBeLessThanOrEqual(3)
  expect(frio.diez, 'con -10° se sale, pero dentro del aire').toBeLessThanOrEqual(5.5)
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

  // Semana: el dibujo y las temperaturas en una fila, bajo el día.
  const semana = page.locator(`[data-eje] [data-tiempo="${DE_HOY.fecha}"]`)
  const fila = semana.locator(':scope > span').first()
  expect(await tamano(fila.locator(':scope > span').first())).toBeGreaterThanOrEqual(22)
  const maxima = fila.locator(':scope > span').nth(1)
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

// ─── El tiempo hora a hora y el resumen del día en el mes (23-12-2026) ────────────

const estadoDe = (codigo: number) => es.calendario.tiempo.estados[estadoDelTiempo(codigo)!.estado]

/**
 * Las parejas de cosas del canal de horas que se pisan: cada etiqueta de hora y cada tiempo
 * van en el mismo canal, centrados la una sobre su raya y el otro a media altura de su franja,
 * y no pueden tocarse ni con el suelo de 28 px de escritorio.
 */
async function lasQueSePisanEnElCanal(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const canal = document.querySelector('[data-eje] [data-tiempo-hora]')!.parentElement!
    // Sin las rayas de cada hora (vacías y decorativas): cruzan el canal entero por debajo de las etiquetas.
    const piezas = [...canal.children]
      .map(el => ({ texto: (el.textContent ?? '').trim(), r: el.getBoundingClientRect() }))
      .filter(p => p.texto !== '')
    const choques: string[] = []
    for (let i = 0; i < piezas.length; i++) {
      for (let j = i + 1; j < piezas.length; j++) {
        const a = piezas[i].r
        const b = piezas[j].r
        if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) {
          choques.push(`«${piezas[i].texto}» y «${piezas[j].texto}»`)
        }
      }
    }
    return choques
  })
}

test('en la vista Día, cada hora lleva su tiempo y su porcentaje de lluvia, y donde llueve se nota', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  await elegirVista(page, 'Día')

  const filas = page.locator('[data-eje] [data-tiempo-hora]')
  await expect.poll(() => filas.count()).toBeGreaterThanOrEqual(15)

  // De 16 a 19 llueve: la hora lo dice con su porcentaje, en negrita, y su etiqueta con palabras.
  const lluviosa = HORAS_DE_HOY[17]
  const hora17 = page.locator(`[data-tiempo-hora="${DE_HOY.fecha}T17"]`)
  await expect(hora17).toHaveAttribute('aria-label', es.calendario.tiempo.deLaHora(17, estadoDe(lluviosa.codigo), lluviosa.temp, lluviosa.lluvia))
  await expect(hora17).toContainText(`${lluviosa.temp}°`)
  await expect(hora17).toContainText(`${lluviosa.lluvia} %`)
  await expect(hora17.locator('span').last()).toHaveCSS('font-weight', '700')

  // A media mañana no llueve, **y el porcentaje sale igual**: se mira para saber cuándo sí y cuándo no.
  // Va apagado y sin negrita, para que lo que llueve se note de un vistazo.
  const seca = HORAS_DE_HOY[10]
  const hora10 = page.locator(`[data-tiempo-hora="${DE_HOY.fecha}T10"]`)
  await expect(hora10).toContainText(`${seca.temp}°`)
  await expect(hora10).toContainText(`${seca.lluvia} %`)
  await expect(hora10.locator('span').last()).not.toHaveCSS('font-weight', '700')
  await expect(hora10.locator('span').last()).not.toHaveCSS('color', await hora17.locator('span').last().evaluate(el => getComputedStyle(el).color))

  // **El 0 % no se dice**: la hora sin probabilidad no lleva gota ni número (solo el dibujo y los grados) y toda
  // hora con alguna, aunque sea un 1 %, sí. Se compara cada hora del canal con los datos de la demo.
  const delCanal = await filas.evaluateAll(els => els.map(el => ({
    hora: Number(el.getAttribute('data-tiempo-hora')!.slice(-2)),
    gotas: el.querySelectorAll('svg.lucide-droplet').length,
    dicePorcentaje: /%/.test(el.textContent ?? ''),
  })))
  for (const f of delCanal) {
    const hay = HORAS_DE_HOY[f.hora].lluvia !== null && HORAS_DE_HOY[f.hora].lluvia! > 0
    expect(f.dicePorcentaje, `la hora ${f.hora} ${hay ? 'dice' : 'no dice'} su porcentaje`).toBe(hay)
    expect(f.gotas, `la hora ${f.hora} ${hay ? 'lleva' : 'no lleva'} gota`).toBe(hay ? 1 : 0)
  }

  // La línea del día dice cuándo, con la palabra una sola vez: «57 % de lluvia · 16–19 h».
  await expect(page.locator('[data-eje] [data-tiempo]')).toContainText(
    `${es.calendario.tiempo.lluvia(DE_HOY.lluvia!)} · ${es.calendario.tiempo.tramo(LLUVIA_DE_HOY.desde, LLUVIA_DE_HOY.hasta)}`)

  await sinDesbordar(page)
  expect(await lasQueSePisanEnElCanal(page)).toEqual([])
})

test('en la vista Día, un día sin lluvia dice igualmente su porcentaje (aunque sea bajo)', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  await elegirVista(page, 'Día')
  // El 18 de junio llueve y el 19 no: la línea del 19 dice su porcentaje, que está bajo `LLUVIA_QUE_SE_DICE`.
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Día siguiente' }).click()
  const seco = PREVISION[2]
  expect(ventanaDeLluvia(horasDeDemo(seco)), 'el 19 no llueve en la demo').toBeNull()
  expect(seco.lluvia!, 'y su porcentaje es de los que no se decían').toBeLessThan(LLUVIA_QUE_SE_DICE)
  const linea = page.locator(`[data-eje] [data-tiempo="${seco.fecha}"]`)
  await expect(linea).toContainText(es.calendario.tiempo.lluvia(seco.lluvia!))
  await expect(linea).not.toContainText(/\d+ a \d+ h/)
  await sinDesbordar(page)
})

test('en la vista Día, la hora con 0 % de lluvia no dice nada de lluvia: ni gota ni número', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  await elegirVista(page, 'Día')
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Día siguiente' }).click()
  // El 19 a las 16 h la demo da 0 %; a las 15 h (14 %) y a las 17 h (1 %) hay poca, pero hay.
  const horas19 = horasDeDemo(PREVISION[2])
  expect(horas19[16].lluvia, 'la demo tiene una hora con 0 % que probar').toBe(0)
  const cero = page.locator(`[data-tiempo-hora="${PREVISION[2].fecha}T16"]`)
  await expect(cero).toBeVisible()
  await expect(cero).toContainText(`${horas19[16].temp}°`)
  await expect(cero).not.toContainText('%')
  await expect(cero.locator('svg.lucide-droplet')).toHaveCount(0)
  for (const h of [15, 17]) {
    const baja = page.locator(`[data-tiempo-hora="${PREVISION[2].fecha}T${h}"]`)
    await expect(baja, `la hora ${h}`).toContainText(`${horas19[h].lluvia} %`)
    await expect(baja.locator('svg.lucide-droplet'), `la hora ${h}`).toHaveCount(1)
  }
  // Las temperaturas siguen en su sitio aunque falte la lluvia: la fila del 0 % no se corre.
  const izquierda = async (hora: number) => (await page.locator(`[data-tiempo-hora="${PREVISION[2].fecha}T${hora}"] span:nth-child(2)`).boundingBox())!.x
  expect(await izquierda(16), 'la temperatura cae en la misma vertical que la de las horas con lluvia').toBeCloseTo(await izquierda(15), 0)
  await sinDesbordar(page)
})

/** Una fecha de la demo en que **hoy** tiene 0 % de lluvia (el día, no solo una hora): ninguno de los tres primeros del 17 de junio lo tiene. */
function fechaConDiaSeco() {
  for (let d = 1; d <= 60; d++) {
    const fecha = new Date(2026, 5, 1 + d)
    const prevision = previsionDeDemo(fecha)
    if (prevision[0].lluvia === 0) return { fecha: new Date(2026, 5, 1 + d, 14), prevision }
  }
  throw new Error('la demo no tiene ningún día con 0 % en dos meses')
}

test('un día con 0 % de lluvia no dice nada de lluvia, ni en la línea de Día ni en la cabecera de la semana', async ({ page }) => {
  const { fecha, prevision } = fechaConDiaSeco()
  const seco = prevision[0]
  await conCiudad(page)
  await page.clock.setFixedTime(fecha)
  await page.goto('/calendar')

  // Semana: hoy es el primer día (la semana de móvil arranca hoy). Su cabecera dice las temperaturas y nada más.
  const chip = page.locator(`[data-eje] [data-tiempo="${seco.fecha}"]`)
  await expect(chip).toBeVisible()
  await expect(chip).toContainText(`${seco.max}°`)
  await expect(chip).not.toContainText('%')
  await expect(chip.locator('svg.lucide-droplet')).toHaveCount(0)
  // El resto de los tres primeros, si llueve algo, sí lo dice: la regla es el 0, no el día.
  for (const dia of prevision.slice(1, 3)) {
    const otro = page.locator(`[data-eje] [data-tiempo="${dia.fecha}"]`)
    if (dia.lluvia! > 0) await expect(otro, dia.fecha).toContainText(`${dia.lluvia} %`)
    else await expect(otro, dia.fecha).not.toContainText('%')
  }

  // Día: la línea tampoco dice «0 % de lluvia» (al lector de pantalla se le dice igual, en el `aria-label`).
  await elegirVista(page, 'Día')
  const linea = page.locator('[data-eje] [data-tiempo]')
  await expect(linea).toContainText(`${seco.max}°`)
  await expect(linea).not.toContainText('%')
  await expect(linea.locator('svg.lucide-droplet')).toHaveCount(0)
  await expect(linea).toHaveAttribute('aria-label', new RegExp(`${seco.lluvia} % de probabilidad de lluvia`))
  await sinDesbordar(page)
})

test('en la semana, el día va solo en su fila y el dibujo del tiempo, delante de las temperaturas', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  for (const dia of PREVISION.slice(0, 3)) {
    // La previsión llega de forma asíncrona: se espera al chip antes de medirlo.
    await expect(page.locator(`[data-eje] [data-tiempo="${dia.fecha}"]`), dia.fecha).toBeVisible()
    const m = await page.evaluate(fecha => {
      const chip = document.querySelector<HTMLElement>(`[data-eje] [data-tiempo="${fecha}"]`)!
      const cabecera = chip.parentElement!
      const filaDelDia = cabecera.firstElementChild as HTMLElement
      const [fila] = [...chip.children] as HTMLElement[]
      const [dibujo, grados] = [...fila.children] as HTMLElement[]
      const caja = (el: Element) => el.getBoundingClientRect()
      return {
        dibujoEnLaFilaDelDia: filaDelDia.contains(dibujo),
        elDiaSoloTieneDiaYNumero: filaDelDia.children.length === 2 && !/\p{Extended_Pictographic}/u.test(filaDelDia.textContent ?? ''),
        // El dibujo y los grados son una misma fila: se solapan en vertical y el dibujo va primero.
        mismaFila: caja(dibujo).top < caja(grados).bottom && caja(grados).top < caja(dibujo).bottom,
        dibujoAntes: caja(dibujo).right <= caja(grados).left + 0.5,
        debajoDelDia: caja(chip).top >= caja(filaDelDia).bottom - 0.5,
        dentro: caja(chip).right <= caja(cabecera).right + 0.5 && caja(chip).left >= caja(cabecera).left - 0.5,
        grados: grados.querySelector('svg.lucide-thermometer') !== null,
      }
    }, dia.fecha)
    expect(m.dibujoEnLaFilaDelDia, `${dia.fecha}: el dibujo no va en la fila del día`).toBe(false)
    expect(m.elDiaSoloTieneDiaYNumero, `${dia.fecha}: la fila del día lleva solo el nombre y el número`).toBe(true)
    expect(m.mismaFila, `${dia.fecha}: el dibujo va en la fila de las temperaturas`).toBe(true)
    expect(m.dibujoAntes, `${dia.fecha}: y delante de ellas`).toBe(true)
    expect(m.debajoDelDia, `${dia.fecha}: bajo el día`).toBe(true)
    expect(m.dentro, `${dia.fecha}: dentro de su columna`).toBe(true)
    expect(m.grados, `${dia.fecha}: las temperaturas llevan termómetro`).toBe(true)
  }

  // Con frío (`-5°/-8°`: dos signos más) la fila sigue dentro de su columna de 110 px. Solo cabe porque el dibujo
  // y las temperaturas comparten fila sin más holgura que el relleno de la derecha: si un retoque ensancha algo, salta aquí.
  await expect(page.locator(`[data-eje] [data-tiempo="${PREVISION[0].fecha}"]`)).toBeVisible()
  const invierno = await page.evaluate(fecha => {
    const chip = document.querySelector<HTMLElement>(`[data-eje] [data-tiempo="${fecha}"]`)!
    const grados = (chip.firstElementChild as HTMLElement).children[1] as HTMLElement
    grados.childNodes[1].textContent = '-5°'
    grados.lastChild!.textContent = '/-8°'
    return chip.firstElementChild!.getBoundingClientRect().right <= chip.parentElement!.getBoundingClientRect().right + 0.5
  }, PREVISION[0].fecha)
  expect(invierno, 'la fila de las temperaturas con frío cabe en su columna').toBe(true)
  await sinDesbordar(page)
})

test('donde hay sitio con palabras (Semana y la línea de Día), la temperatura lleva termómetro y la lluvia su gota', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')

  // Semana: los tres primeros días llevan las dos cosas (el 19 también: con horas, la lluvia se dice aunque sea baja, que no es 0).
  for (const dia of PREVISION.slice(0, 3)) {
    const chip = page.locator(`[data-eje] [data-tiempo="${dia.fecha}"]`)
    await expect(chip.locator('svg.lucide-thermometer'), dia.fecha).toHaveCount(1)
    await expect(chip.locator('svg.lucide-droplet'), dia.fecha).toHaveCount(1)
  }

  // Día: lo mismo en su línea.
  await elegirVista(page, 'Día')
  const linea = page.locator('[data-eje] [data-tiempo]')
  await expect(linea.locator('svg.lucide-thermometer')).toHaveCount(1)
  await expect(linea.locator('svg.lucide-droplet')).toHaveCount(1)

  // Y la línea **salta de grupo** si no cabe, en vez de quedarse recortada por el borde de la tarjeta:
  // se le pone el nombre de estado más largo y se mide que sigue dentro (con ~370 px de línea, no cabe en una).
  const dentro = await linea.evaluate(el => {
    const grupo = el.querySelector('span.whitespace-nowrap')!
    grupo.firstChild!.textContent = 'Chubascos de nieve · '
    const caja = el.parentElement!.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    return { cabe: r.right <= caja.right + 0.5 && r.left >= caja.left - 0.5, alto: r.height, ancho: el.scrollWidth <= el.clientWidth + 1 }
  })
  expect(dentro.cabe, 'la línea del día cabe en su tarjeta aunque el estado sea largo').toBe(true)
  expect(dentro.ancho, 'y no se sale por dentro').toBe(true)
  expect(dentro.alto, 'a costa de partirse en dos líneas').toBeGreaterThan(30)
  await sinDesbordar(page)
})

test('el porcentaje más ancho que puede salir (100 %, con frío) cabe en el canal de horas', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  await elegirVista(page, 'Día')
  await expect.poll(() => page.locator('[data-eje] [data-tiempo-hora]').count()).toBeGreaterThan(0)

  // Se escribe en una hora el peor caso —temperatura de dos cifras con signo y `100 %`— y se mide:
  // tiene que quedar dentro del canal, que no se ensancha por nadie.
  const medidas = await page.evaluate(() => {
    const fila = document.querySelector('[data-eje] [data-tiempo-hora]') as HTMLElement
    const canal = fila.parentElement!.getBoundingClientRect()
    const [, temperatura, lluvia] = [...fila.children] as HTMLElement[]
    temperatura.textContent = '-10°'
    lluvia.lastChild!.textContent = '100 %'
    lluvia.style.fontWeight = '700'
    // Las tres columnas son de ancho fijo: lo que se mide es lo que **asoma** de ellas (la caja de cada
    // pieza), no la de la fila, que no crece aunque el contenido se salga.
    const cajas = [...fila.children].map(c => c.getBoundingClientRect())
    const izquierda = Math.min(...cajas.map(c => c.left))
    const derecha = Math.max(...cajas.map(c => c.right))
    const piezasSeSalen = [...fila.children].some(c => c.scrollWidth > c.clientWidth + 0.5)
    return { izquierda: izquierda - canal.left, derecha: canal.right - derecha, piezasSeSalen }
  })
  expect(medidas.izquierda, 'por el lado de dentro del canal').toBeGreaterThanOrEqual(0)
  expect(medidas.derecha, 'el margen de la derecha sigue siendo el de las horas').toBeGreaterThanOrEqual(7.5)
  expect(medidas.piezasSeSalen, 'ninguna pieza se sale de su columna').toBe(false)
})

test('cada hora tiene su raya, que se ve y sigue por el canal a la misma altura que en la columna', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  await elegirVista(page, 'Día')
  await expect.poll(() => page.locator('[data-eje] [data-tiempo-hora]').count()).toBeGreaterThan(0)

  // Las rayas son los `span` vacíos y decorativos de borde superior, en el canal y en la columna del día.
  const m = await page.evaluate(() => {
    const canal = document.querySelector('[data-eje] [data-tiempo-hora]')!.parentElement!
    const columna = canal.nextElementSibling!
    const rayas = (caja: Element) => [...caja.children].filter(el =>
      el.tagName === 'SPAN' && el.getAttribute('aria-hidden') === 'true' && !(el.textContent ?? '').trim() && getComputedStyle(el).borderTopWidth === '1px')
    const delCanal = rayas(canal)
    const delDia = rayas(columna)
    const luz = (rgb: string) => {
      const [r, g, b] = (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).map(c => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const contraste = (rgb: string) => 1.05 / (luz(rgb) + 0.05)
    return {
      canal: delCanal.length,
      dia: delDia.length,
      desfase: Math.max(...delCanal.map((r, i) => Math.abs(r.getBoundingClientRect().top - delDia[i].getBoundingClientRect().top))),
      // Un color plano (`rgb(…)`): con transparencia (`hairline/70`) el navegador lo devuelve de otra forma y el
      // contraste de abajo no se podría calcular a ojo.
      opaco: delDia.every(r => /^rgb\(\d+, \d+, \d+\)$/.test(getComputedStyle(r).borderTopColor)),
      contraste: Math.min(...delDia.map(r => contraste(getComputedStyle(r).borderTopColor))),
      anchoCanal: Math.min(...delCanal.map(r => r.getBoundingClientRect().width / canal.getBoundingClientRect().width)),
    }
  })
  expect(m.dia, 'una raya por hora, de las 6 a las 22').toBe(17)
  expect(m.canal, 'y las mismas en el canal').toBe(m.dia)
  expect(m.desfase, 'a la misma altura').toBeLessThan(0.5)
  // Sobre blanco: `hairline` al 70 % daba ~1,06:1 y no se veía; el borde normal da ~1,2:1.
  expect(m.opaco, 'la raya es un color y no un borde con transparencia').toBe(true)
  expect(m.contraste, 'la raya se ve').toBeGreaterThanOrEqual(1.1)
  expect(m.anchoCanal, 'cruza el canal entero').toBeGreaterThan(0.99)
})

test('el tiempo por horas solo llega a los tres primeros días: el cuarto vuelve al canal de siempre', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  await elegirVista(page, 'Día')
  const filas = page.locator('[data-eje] [data-tiempo-hora]')
  const canal = () => page.locator('[data-eje] span', { hasText: '07:00' }).first()
    .evaluate(el => el.parentElement!.getBoundingClientRect().width)

  await expect.poll(() => filas.count()).toBeGreaterThan(0)
  expect(await canal()).toBeCloseTo(104, 0)

  // 18 y 19: tienen horas.
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Día siguiente' }).click()
  await expect(page.locator(`[data-eje] [data-tiempo="${PREVISION[2].fecha}"]`)).toBeVisible()
  await expect.poll(() => filas.count()).toBeGreaterThan(0)

  // El 20 ya no: sigue su resumen del día, con su línea, pero el canal no se ensancha para nada.
  await page.getByRole('button', { name: 'Día siguiente' }).click()
  await expect(page.locator(`[data-eje] [data-tiempo="${PREVISION[3].fecha}"]`)).toBeVisible()
  await expect(filas).toHaveCount(0)
  expect(await canal()).toBeCloseTo(56, 0)
  await sinDesbordar(page)
})

test('en la semana, cada día de los tres primeros dice su porcentaje y cuándo llueve; los demás, el porcentaje si merece decirse', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  const t = es.calendario.tiempo

  for (const [i, dia] of PREVISION.slice(0, 7).entries()) {
    const chip = page.locator(`[data-eje] [data-tiempo="${dia.fecha}"]`)
    await expect(chip).toBeVisible()
    const ventana = ventanaDeLluvia(horasDeDemo(dia))
    if (i < 3) {
      // Con horas, el porcentaje del día sale (también el bajo, no el 0 %) **y además** el tramo, si llueve.
      // La cabecera de la columna lo dice corto, en dos líneas: `57 %` y `16–19 h` (las palabras, en el aria-label).
      await expect(chip, dia.fecha).toContainText(`${dia.lluvia} %`)
      if (ventana) {
        await expect(chip, dia.fecha).toContainText(t.tramoCorto(ventana.desde, ventana.hasta))
        await expect(chip, dia.fecha).toHaveAttribute('aria-label', new RegExp(`${t.etiqueta('', 0, 0, null, ventana).split(', ').at(-1)}$`))
      } else {
        await expect(chip, dia.fecha).not.toContainText(/\d+–\d+ h/)
      }
    } else {
      // Sin horas: lo que había, el porcentaje del día si merece decirse.
      await expect(chip, dia.fecha).not.toContainText(/\d+–\d+ h/)
      if (dia.lluvia !== null && dia.lluvia >= LLUVIA_QUE_SE_DICE) await expect(chip, dia.fecha).toContainText(`${dia.lluvia} %`)
      else await expect(chip, dia.fecha).not.toContainText('%')
    }
  }
  await sinDesbordar(page)
})

test('en la semana, cada hora de los tres primeros días en que llueve dice su porcentaje, dentro de su franja y sin estorbar', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  await elegirVista(page, 'Semana')

  // Las horas de lluvia que debe haber: las de los tres primeros días (los que tienen horas) desde
  // `LLUVIA_QUE_SE_DICE`, la misma regla que el mes. Las de 3 o 5 % de cada hora no salen.
  const esperadas = PREVISION.slice(0, 3)
    .flatMap(horasDeDemo)
    .filter(h => h.lluvia !== null && h.lluvia >= LLUVIA_QUE_SE_DICE && h.hora >= 7 && h.hora < 22)
  expect(esperadas.length, 'la demo tiene horas de lluvia que probar').toBeGreaterThan(0)
  const clave = (h: { fecha: string; hora: number }) => `${h.fecha}T${String(h.hora).padStart(2, '0')}`
  const etiquetas = page.locator('[data-eje] [data-lluvia-hora]')
  await expect(etiquetas).toHaveCount(esperadas.length)

  const medidas = await etiquetas.evaluateAll(lista => lista.map(el => {
    const columna = el.parentElement!
    const r = el.getBoundingClientRect()
    const col = columna.getBoundingClientRect()
    const hora = el.getAttribute('data-lluvia-hora')!.slice(-2)
    // La franja de esa hora de ese día: su botón de «apuntar algo».
    const franja = columna.querySelector(`button[aria-label$="a las ${hora}:00"]`)!.getBoundingClientRect()
    return {
      clave: el.getAttribute('data-lluvia-hora')!,
      texto: (el as HTMLElement).innerText.replace(/\s+/g, ''),
      aria: el.getAttribute('aria-hidden'),
      sinPulsar: getComputedStyle(el).pointerEvents,
      enSuFranja: r.top >= franja.top - 0.5 && r.bottom <= franja.bottom + 0.5,
      enSuColumna: r.left >= col.left - 0.5 && r.right <= col.right + 0.5,
    }
  }))
  expect(medidas.map(m => m.clave).sort()).toEqual(esperadas.map(clave).sort())
  for (const m of medidas) {
    const h = esperadas.find(e => clave(e) === m.clave)!
    expect(m.texto, `${m.clave} dice su porcentaje`).toBe(String(h.lluvia))
    expect(m.aria, `${m.clave} no se lee dos veces`).toBe('true')
    expect(m.sinPulsar, `${m.clave} deja pasar el dedo a la franja`).toBe('none')
    expect(m.enSuFranja, `${m.clave} dentro de su franja`).toBe(true)
    expect(m.enSuColumna, `${m.clave} dentro de su columna`).toBe(true)
  }
  // Pulsar donde hay una etiqueta sigue abriendo el alta de esa hora (la etiqueta no se come el toque).
  const primera = esperadas[0]
  await page.locator(`[data-eje] [data-lluvia-hora="${clave(primera)}"]`).click({ force: true })
  await expect(page.getByRole('dialog', { name: 'Apuntar en el calendario' })).toBeVisible()
  await page.keyboard.press('Escape')

  // En la vista Día ya van en el canal: las etiquetas de la semana no salen.
  await elegirVista(page, 'Día')
  await expect(page.locator('[data-eje] [data-tiempo-hora]').first()).toBeVisible()
  await expect(page.locator('[data-lluvia-hora]')).toHaveCount(0)
  await sinDesbordar(page)
})

/**
 * La lluvia del día en el mes (`data-lluvia-dia`): la gota y el porcentaje, **solo en los días con
 * lluvia que merece decirse** y sin tocar nada de la celda. Se mide cada celda: que quede dentro,
 * que no pise el dibujo del tiempo ni el número del día escrito ni los puntos de actividad, y
 * (en escritorio) tampoco los títulos de lo que hay ese día.
 */
async function lluviaDelMes(page: Page) {
  return page.evaluate(() => {
    const salidaDelFlujo = (el: Element, tope: Element) => {
      for (let e: Element | null = el; e && e !== tope; e = e.parentElement) if (getComputedStyle(e).position === 'absolute') return true
      return false
    }
    const choca = (a: DOMRect, b: DOMRect) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5
    return [...document.querySelectorAll<HTMLElement>('.rejilla-mes [data-lluvia-dia]')].map(el => {
      const boton = el.closest('button')!
      const celda = boton.getBoundingClientRect()
      const r = el.getBoundingClientRect()
      const texto = document.createRange()
      texto.selectNodeContents(boton.children[0])
      const dibujo = boton.querySelector('[data-tiempo]')!.children[0].getBoundingClientRect()
      const puntos = boton.querySelector('span.lg\\:hidden')!.getBoundingClientRect()
      const titulos = [...(boton.parentElement?.querySelectorAll('.etiqueta-persona') ?? [])].map(t => t.getBoundingClientRect())
      return {
        fecha: el.getAttribute('data-lluvia-dia')!,
        // `innerText` y no `textContent`: el signo va oculto por CSS en el móvil.
        texto: el.innerText.replace(/\s+/g, ''),
        fueraDeFlujo: salidaDelFlujo(el, boton),
        dentro: r.left >= celda.left - 0.5 && r.right <= celda.right + 0.5 && r.top >= celda.top - 0.5 && r.bottom <= celda.bottom + 0.5,
        // Del número cuenta **la tinta de las cifras**, no la caja de su línea: esa trae aire de
        // interlineado arriba y abajo (19 px para unas cifras de 10) y la lluvia, que va en la esquina
        // justo encima y a la derecha de las cifras, la rozaría en la caja sin tocar ni un píxel pintado.
        tapaNumero: (() => {
          const caja = texto.getBoundingClientRect()
          return choca(r, new DOMRect(caja.left, caja.top + caja.height * 0.26, caja.width, caja.height * 0.53))
        })(),
        // Cuánto aire queda entre el pie de la lluvia y lo alto de las cifras (negativo: la pisa).
        aireSobreLasCifras: (() => {
          const caja = texto.getBoundingClientRect()
          return caja.top + caja.height * 0.26 - r.bottom
        })(),
        aLaDerechaDelDibujo: r.left >= dibujo.right - 0.5,
        tapaDibujo: choca(r, dibujo),
        tapaPuntos: choca(r, puntos),
        tapaTitulos: titulos.some(t => choca(r, t)),
      }
    })
  })
}

test('en el mes, cada celda con previsión lleva el resumen de su día, sin hacer crecer la celda ni tapar nada', async ({ page }) => {
  await conCiudad(page)
  await page.clock.setFixedTime(HOY)
  await page.goto('/calendar')
  await elegirVista(page, 'Mes')

  // Del 17 de junio al 2 de julio: los dieciséis días de la previsión que caen en la rejilla de junio.
  const chips = page.locator('.rejilla-mes [data-tiempo]')
  await expect(chips).toHaveCount(PREVISION.length)

  const medidas = await chips.evaluateAll(lista => lista.map(chip => {
    const boton = chip.closest('button')!
    const celda = boton.getBoundingClientRect()
    const r = chip.getBoundingClientRect()
    const puntos = boton.querySelector('span.lg\\:hidden')!.getBoundingClientRect()
    const numero = boton.children[0].getBoundingClientRect()
    const choca = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    // En el móvil el dibujo y la lluvia van en **una sola pieza**, centrada en la celda y en una franja propia
    // sobre el número: se mide el conjunto (el dibujo y, si hay, la lluvia) y no cada uno por separado.
    const lluvia = boton.querySelector('[data-lluvia-dia]')?.getBoundingClientRect()
    const pieza = lluvia ? new DOMRect(Math.min(r.left, lluvia.left), Math.min(r.top, lluvia.top), Math.max(r.right, lluvia.right) - Math.min(r.left, lluvia.left), Math.max(r.bottom, lluvia.bottom) - Math.min(r.top, lluvia.top)) : r
    const salidaDelFlujo = (el: Element) => {
      for (let e: Element | null = el; e && e !== boton; e = e.parentElement) if (getComputedStyle(e).position === 'absolute') return true
      return false
    }
    return {
      fecha: chip.getAttribute('data-tiempo'),
      fueraDeFlujo: salidaDelFlujo(chip),
      centrada: Math.abs((pieza.left + pieza.right) / 2 - (celda.left + celda.right) / 2) < 2,
      sobreElNumero: pieza.bottom <= numero.top + 0.5,
      dentro: r.left >= celda.left - 0.5 && r.right <= celda.right + 0.5 && r.top >= celda.top - 0.5 && r.bottom <= celda.bottom + 0.5,
      tapaPuntos: choca(r, puntos),
      // Del círculo del número solo cuenta lo que se ve: el número escrito, no su caja.
      tapaNumero: (() => {
        const texto = document.createRange()
        texto.selectNodeContents(boton.children[0])
        return choca(r, texto.getBoundingClientRect())
      })(),
      ancho: numero.width,
      maxVisible: getComputedStyle(chip.children[1]).display !== 'none',
    }
  }))
  for (const m of medidas) {
    expect(m.fueraDeFlujo, `${m.fecha} fuera del flujo`).toBe(true)
    expect(m.centrada, `${m.fecha} centrada en su celda`).toBe(true)
    expect(m.sobreElNumero, `${m.fecha} en su franja, sobre el círculo del número`).toBe(true)
    expect(m.dentro, `${m.fecha} dentro de su celda`).toBe(true)
    expect(m.tapaPuntos, `${m.fecha} tapa los puntos`).toBe(false)
    expect(m.tapaNumero, `${m.fecha} tapa el número`).toBe(false)
    // En el móvil, solo el dibujo: la máxima no cabe en una celda de ~55 px.
    expect(m.maxVisible, `${m.fecha} máxima a 390 px`).toBe(false)
  }

  // El botón del día lo dice con palabras (el dibujo, dentro de un botón, no lo lee nadie).
  const etiqueta = es.calendario.tiempo.etiqueta(ESTADO_DE_HOY, DE_HOY.max, DE_HOY.min, DE_HOY.lluvia)
  expect(await page.locator('button[aria-label*="17 de junio"]').first().getAttribute('aria-label')).toContain(etiqueta)

  // La lluvia del día: solo donde merece decirse, con su número, y sin pisar nada.
  const lluvias = await lluviaDelMes(page)
  const llueve = PREVISION.filter(d => d.lluvia !== null && d.lluvia >= LLUVIA_QUE_SE_DICE)
  expect(llueve.length, 'la demo tiene días de lluvia que probar').toBeGreaterThan(0)
  expect(lluvias.map(l => l.fecha)).toEqual(llueve.map(d => d.fecha))
  for (const l of lluvias) {
    const dia = PREVISION.find(d => d.fecha === l.fecha)!
    // En el móvil, solo el número: la gota ya dice qué es y el `%` no cabe.
    expect(l.texto, `${l.fecha} dice su porcentaje`).toBe(String(dia.lluvia))
    expect(l.fueraDeFlujo, `${l.fecha} fuera del flujo`).toBe(true)
    expect(l.dentro, `${l.fecha} dentro de su celda`).toBe(true)
    expect(l.tapaNumero, `${l.fecha} tapa el número`).toBe(false)
    expect(l.tapaDibujo, `${l.fecha} tapa el dibujo`).toBe(false)
    expect(l.tapaPuntos, `${l.fecha} tapa los puntos`).toBe(false)
    // En el móvil, la lluvia va en la esquina de arriba a la derecha, en la fila del dibujo (que va a la
    // izquierda) y con aire sobre las cifras: apilada bajo el dibujo, como estuvo, quedaba pegada a ellas.
    expect(l.aLaDerechaDelDibujo, `${l.fecha} a la derecha del dibujo`).toBe(true)
    expect(l.aireSobreLasCifras, `${l.fecha} aire sobre las cifras`).toBeGreaterThanOrEqual(4)
  }
  // El peor caso, `100`, con su gota: es el que obligaba a quitarla. Se escribe en la primera celda y se mide.
  await page.locator('.rejilla-mes [data-lluvia-dia]').first().evaluate(el => { el.childNodes[1].textContent = '100' })
  const cien = (await lluviaDelMes(page))[0]
  expect(cien.texto).toBe('100')
  expect(cien.dentro, '100 dentro de su celda').toBe(true)
  expect(cien.tapaDibujo, '100 tapa el dibujo').toBe(false)
  expect(cien.tapaNumero, '100 tapa el número').toBe(false)
  expect(cien.aLaDerechaDelDibujo, '100 a la derecha del dibujo').toBe(true)
  // Y un día seco no lleva nada: ni gota ni número.
  const seco = PREVISION.find(d => d.lluvia !== null && d.lluvia < LLUVIA_QUE_SE_DICE)!
  await expect(page.locator(`.rejilla-mes [data-lluvia-dia="${seco.fecha}"]`)).toHaveCount(0)
  await sinDesbordar(page)
})

test.describe('en escritorio', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })

  test('el mes dice el dibujo a la izquierda y la máxima a la derecha, con el número en medio', async ({ page }) => {
    await conCiudad(page)
    await page.clock.setFixedTime(HOY)
    await page.goto('/calendar')
    await page.getByRole('button', { name: 'Mes', exact: true }).click()

    const chip = page.locator(`.rejilla-mes [data-tiempo="${DE_HOY.fecha}"]`)
    await expect(chip).toBeVisible()
    await expect(chip).toContainText(`${DE_HOY.max}°`)
    const m = await chip.evaluate(el => {
      const boton = el.closest('button')!
      const celda = boton.getBoundingClientRect()
      const texto = document.createRange()
      texto.selectNodeContents(boton.children[0])
      const numero = texto.getBoundingClientRect()
      const dibujo = el.children[0].getBoundingClientRect()
      const maxima = el.children[1].getBoundingClientRect()
      return { celda, numero, dibujo, maxima }
    })
    expect(m.dibujo.right, 'el dibujo, antes del número').toBeLessThanOrEqual(m.numero.left)
    expect(m.maxima.left, 'la máxima, después del número').toBeGreaterThanOrEqual(m.numero.right)
    expect(m.dibujo.left).toBeGreaterThanOrEqual(m.celda.left)
    expect(m.maxima.right).toBeLessThanOrEqual(m.celda.right)
  })

  test('el mes dice la lluvia del día bajo la máxima, sin pisar el número ni los títulos', async ({ page }) => {
    await conCiudad(page)
    await page.clock.setFixedTime(HOY)
    await page.goto('/calendar')
    await page.getByRole('button', { name: 'Mes', exact: true }).click()
    await expect(page.locator('.rejilla-mes [data-lluvia-dia]').first()).toBeVisible()
    const lluvias = await lluviaDelMes(page)
    expect(lluvias.length).toBeGreaterThan(0)
    for (const l of lluvias) {
      const dia = PREVISION.find(d => d.fecha === l.fecha)!
      // En escritorio sí hay sitio para el signo.
      expect(l.texto, `${l.fecha} dice su porcentaje con el signo`).toBe(`${dia.lluvia}%`)
      expect(l.dentro, `${l.fecha} dentro de su celda`).toBe(true)
      expect(l.tapaNumero, `${l.fecha} tapa el número`).toBe(false)
      expect(l.tapaDibujo, `${l.fecha} tapa el dibujo`).toBe(false)
      expect(l.tapaTitulos, `${l.fecha} tapa un título`).toBe(false)
    }
  })

  test('la vista Día no pisa ni una hora con su tiempo, ni con el suelo de 28 px', async ({ page }) => {
    await conCiudad(page)
    await page.clock.setFixedTime(HOY)
    // Una ventana baja: es lo que deja el eje en su suelo de 28 px por hora.
    await page.setViewportSize({ width: 1440, height: 640 })
    await page.goto('/calendar')
    await page.getByRole('button', { name: 'Día', exact: true }).click()
    await expect.poll(() => page.locator('[data-eje] [data-tiempo-hora]').count()).toBeGreaterThanOrEqual(15)
    const franja = await page.getByRole('button', { name: 'Apuntar algo el 17 de junio a las 10:00' }).boundingBox()
    expect(franja!.height).toBeLessThan(30)
    expect(await lasQueSePisanEnElCanal(page)).toEqual([])
  })
})
