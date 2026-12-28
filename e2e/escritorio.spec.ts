import { test, expect } from '@playwright/test'
import { abrirBloque } from './vistas'

// Escritorio, desde `lg` (1024 px). El resto de la suite corre en un Pixel 7,
// así que sin esto nada vigilaría el layout ancho: la barra lateral podría
// desaparecer o la rejilla de comidas romperse y todo seguiría en verde.
//
// Las dos mitades importan por igual. Que en escritorio manda `SideNav`, y que
// **por debajo de `lg` no cambia nada**, que es la condición con la que se hizo:
// de ahí el test a 1023 px, un píxel por debajo del corte.

const RUTAS = ['/home', '/calendar', '/tasks', '/lists', '/meals', '/finances', '/docs', '/settings']

// `SideNav` tiene nombre accesible; `BottomNav` no, así que se localiza por lo
// que la define: la barra pegada abajo. Si algún día se le pone un aria-label,
// esto se cambia por getByRole.
const BARRA_ABAJO = 'nav.fixed.bottom-0'

// El botón de guardar del sheet del calendario, por lo que es y no por lo que
// dice: desde que el `+` de la cabecera se llama "Apuntar algo", buscar el
// guardar por /Apuntar/ engancha los dos y Playwright para por ambigüedad.
const GUARDAR_EVENTO = 'button[type="submit"][form="event-form"]'

/**
 * La rejilla de comidas, medida por lo que es y no por lo que dice: la única
 * con ocho columnas (la de la franja más los siete días). Buscarla por el texto
 * "Franja" no vale, porque el sheet de comidas cerrado tiene un campo que se
 * llama igual.
 */
async function medirRejilla(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const rejilla = [...document.querySelectorAll('div.grid')].find(
      el => getComputedStyle(el).gridTemplateColumns.split(' ').length === 8
    )
    if (!rejilla) return null
    let caja: HTMLElement | null = rejilla.parentElement
    while (caja && getComputedStyle(caja).overflowX !== 'auto') caja = caja.parentElement
    return {
      primeraColumna: getComputedStyle(rejilla).gridTemplateColumns.split(' ')[0],
      scroll: caja?.scrollWidth ?? 0,
      ancho: caja?.clientWidth ?? 0,
    }
  })
}

/**
 * Cuántas columnas tiene la rejilla de una sección, buscada por su título. `0`
 * si esa sección no es una rejilla, que es lo que tiene que pasar en móvil.
 */
async function columnasDeSeccion(page: import('@playwright/test').Page, titulo: string) {
  return page.evaluate(t => {
    const cabecera = [...document.querySelectorAll('h2')].find(h => h.textContent?.trim() === t)
    const seccion = cabecera?.closest('section')
    if (!seccion) return -1
    const cols = getComputedStyle(seccion).gridTemplateColumns
    return cols === 'none' ? 0 : cols.split(' ').length
  }, titulo)
}

/**
 * Columnas de una caja de tarjetas, localizada por el `space-y-3` que lleva de
 * base y por tener varias tarjetas dentro. `0` si no es rejilla.
 */
async function columnasDeTarjetas(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const caja = [...document.querySelectorAll('div')].find(
      el => el.className.toString().includes('space-y-3') && el.querySelectorAll(':scope > button, :scope > article').length >= 2
    )
    if (!caja) return -1
    const cols = getComputedStyle(caja).gridTemplateColumns
    return cols === 'none' ? 0 : cols.split(' ').length
  })
}

/**
 * Dónde cae la lista de secciones de Ajustes respecto al panel que enseña. En
 * escritorio es la columna de la izquierda; por debajo de `lg`, una fila encima.
 */
async function ajustesSeccionesYPanel(page: import('@playwright/test').Page) {
  const secciones = (await page.getByRole('tablist', { name: 'Secciones de ajustes' }).boundingBox())!
  const panel = (await page.locator('#panel-familia').boundingBox())!
  return { secciones, panel }
}

test.describe('escritorio a 1440 px', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })

  test('la portada enseña la app junto al titular y permite llegar al registro', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(800)

    const captura = page.getByRole('img', { name: /Pantalla de Inicio/ })
    await expect(captura).toBeInViewport()
    const caja = (await captura.boundingBox())!
    const titular = (await page.getByRole('heading', { level: 1 }).boundingBox())!
    expect(caja.x, 'la captura se monta sobre el titular').toBeGreaterThanOrEqual(titular.x + titular.width)
    await expect(page.getByRole('link', { name: 'Crear mi familia', exact: true }).first()).toBeInViewport()

    const historia = (await page.locator('#por-que').boundingBox())!
    expect(historia.width, 'el texto de Omar vuelve a ir en una columna estrecha').toBeGreaterThan(1000)

    const orden = await page.evaluate(() => ['asi-se-ve', 'entrar', 'por-que'].map(id => document.getElementById(id)!.offsetTop))
    expect(orden[0]).toBeLessThan(orden[1])
    expect(orden[1]).toBeLessThan(orden[2])
    await page.getByRole('link', { name: 'Crear mi familia', exact: true }).first().click()
    await expect(page.locator('#entrar').getByText('Crea tu cuenta', { exact: true })).toBeInViewport()
  })

  test('la portada deja leer el ejemplo en un portátil y permite ampliarlo con teclado', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 })
    await page.goto('/')
    await page.getByRole('button', { name: 'Compra', exact: true }).click()
    const pie = page.locator('#asi-se-ve figcaption')
    await expect(pie).toContainText('café y leche')
    await expect(pie).toBeInViewport({ ratio: 1 })

    const ampliar = page.getByRole('button', { name: 'Ampliar', exact: true })
    await ampliar.press('Enter')
    const panel = page.getByRole('dialog', { name: 'Compra · Vista ampliada' })
    await expect(panel).toBeFocused()
    await expect(panel.getByRole('img', { name: /Pantalla de Listas/ })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel).toHaveAttribute('inert', '')
    await expect(ampliar).toBeFocused()
  })

  // Ajustes fue la última pantalla atada a `max-w-lg`: 512 px de contenido en
  // medio de 1440 con una fila de pastillas encima. Ahora las secciones son
  // columna y el contenido ocupa lo que le toca.
  test('en Ajustes las secciones son la columna de la izquierda', async ({ page }) => {
    await page.goto('/settings')
    await page.waitForTimeout(800)

    const { secciones, panel } = await ajustesSeccionesYPanel(page)
    expect(secciones.x + secciones.width, 'las secciones se montan sobre el contenido').toBeLessThanOrEqual(panel.x)
    expect(Math.abs(secciones.y - panel.y), 'las secciones no arrancan a la altura del contenido').toBeLessThan(24)
    expect(panel.width, 'el contenido sigue en la columna estrecha de móvil').toBeGreaterThan(560)

    // Y la columna se queda a la vista al bajar, que es para lo que se pegó.
    // Quien hace scroll es el `<main>` de `AppShell`, no la ventana: con
    // `window.scrollBy` esto pasaría sin comprobar nada.
    await page.locator('main').evaluate(el => el.scrollBy(0, 500))
    await page.waitForTimeout(400)
    await expect(
      page.getByRole('tab', { name: 'Legal' }),
      'las secciones se han ido con el scroll',
    ).toBeInViewport()
  })

  test('manda la barra lateral y desaparece la de abajo', async ({ page }) => {
    await page.goto('/meals')
    await page.waitForTimeout(800)

    const lateral = page.getByRole('navigation', { name: 'Secciones' })
    await expect(lateral).toBeVisible()
    await expect(page.locator(BARRA_ABAJO)).toBeHidden()

    for (const nombre of ['Inicio', 'Calendario', 'Listas', 'Tareas', 'Comidas', 'Notas', 'Documentos']) {
      await expect(lateral.getByRole('link', { name: nombre })).toBeVisible()
    }

    // El pie: el nombre de quien mira y Ajustes, que es el único camino a
    // Ajustes en escritorio. Es una fila y no un menú que abrir, así que se
    // comprueba que lleva directa a la pantalla, que abre en Familia.
    await expect(lateral.getByText('Carlos')).toBeVisible()
    await lateral.getByRole('link', { name: 'Ajustes' }).click()
    await expect(page).toHaveURL(/\/settings/)
    await expect(page.getByRole('tab', { name: 'Familia' })).toHaveAttribute('aria-selected', 'true')
  })

  // En escritorio la celda del mes escribe los títulos de lo que hay ese día, y
  // tienen que abrir el evento. Estuvieron pintados y muertos: la celda era un
  // solo botón —no caben botones dentro de un botón— y pulsar un título
  // seleccionaba el día sin abrir nada.
  test('un título escrito en la celda del mes abre su evento', async ({ page }) => {
    const hoy = new Date()
    const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`

    await page.goto('/calendar')
    await page.waitForTimeout(900)
    await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
    await page.locator('#event-title').fill('Revisión del coche')
    await page.locator('#event-date').fill(iso)
    await page.locator('#event-start').fill('10:00')
    await page.locator(GUARDAR_EVENTO).click()
    await page.waitForTimeout(700)

    // El botón de la rejilla y no la fila de la agenda de al lado: la celda dice
    // la hora **detrás** del título ("Revisión del coche, a las 10:00") y la fila
    // de la agenda la dice delante, así que el nombre exacto los separa.
    const enLaRejilla = page.getByRole('button', { name: 'Revisión del coche, a las 10:00', exact: true })
    await expect(enLaRejilla).toHaveCount(1)
    await enLaRejilla.click()

    await expect(page.getByRole('dialog', { name: 'Editar lo apuntado' })).toBeVisible()
  })

  // La semana de escritorio arranca **hoy** y no el lunes (24-12-2026), igual que la del móvil
  // (`e2e/semana-movil.spec.ts`): siete días seguidos, las flechas pasan de siete en siete y «Hoy» vuelve.
  test('la vista Semana arranca hoy, sin los días pasados, y las flechas pasan de siete en siete', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-06-17T14:00:00'))
    await page.goto('/calendar')
    await page.getByRole('button', { name: 'Semana', exact: true }).click()
    const dias = async () => {
      const etiquetas = await page.locator('[data-eje] button[aria-label^="Apuntar algo el"]')
        .evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') ?? ''))
      return [...new Set(etiquetas.map(e => /^Apuntar algo el (\d+ de [a-zé]+)/.exec(e)?.[1]))]
    }
    const titulo = page.locator('main').getByRole('heading', { level: 2 }).first()

    // Miércoles 17 → martes 23: el lunes 15 y el martes 16 no están.
    expect(await dias()).toEqual(['17 de junio', '18 de junio', '19 de junio', '20 de junio', '21 de junio', '22 de junio', '23 de junio'])
    await expect(titulo).toContainText('17')
    await expect(titulo).toContainText('23')
    await expect(page.getByRole('button', { name: 'Hoy', exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: 'Semana siguiente' }).click()
    expect((await dias())[0]).toBe('24 de junio')
    await expect(page.getByRole('button', { name: 'Hoy', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Hoy', exact: true }).click()
    expect((await dias())[0]).toBe('17 de junio')
  })

  // La semana de Comidas de escritorio también arranca **hoy** (24-12-2026): siete días desde hoy, las flechas pasan de
  // siete en siete y «Hoy» solo sale estando en otra semana. Antes era la natural, lunes-domingo.
  test('Comidas: la semana arranca hoy, las flechas pasan de siete en siete y «Hoy» vuelve', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-06-17T14:00:00'))
    await page.goto('/meals')
    await expect(page.getByRole('button', { name: 'Semana siguiente' })).toBeVisible()
    const columnas = async () => {
      const etiquetas = await page.locator('button:visible[aria-label^="Copiar menú del"]').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') ?? ''))
      return etiquetas.map(e => e.replace('Copiar menú del ', ''))
    }
    const hoy = page.getByRole('button', { name: 'Hoy', exact: true })

    // Miércoles 17 → martes 23: el lunes 15 y el martes 16 no están.
    expect(await columnas()).toEqual(['17 jun', '18 jun', '19 jun', '20 jun', '21 jun', '22 jun', '23 jun'])
    await expect(page.getByText('17 de junio – 23 de junio 2026')).toBeVisible()
    await expect(hoy).toHaveCount(0)

    await page.getByRole('button', { name: 'Semana siguiente' }).click()
    expect((await columnas())[0]).toBe('24 jun')
    await expect(hoy).toBeVisible()
    await page.getByRole('button', { name: 'Semana anterior' }).click()
    await page.getByRole('button', { name: 'Semana anterior' }).click()
    expect((await columnas())[0]).toBe('10 jun')

    await hoy.click()
    expect((await columnas())[0]).toBe('17 jun')
    await expect(hoy).toHaveCount(0)
  })

  // Las flechas de semana de escritorio medían 32 px dentro de una pastilla (hasta el 27-12-2026), por debajo de los 44
  // de la casa: `movil.spec.ts` solo mide a 390 px y no lo veía. Ahora son las del móvil (`PasoDeSemana`) en los dos sitios.
  test('Comidas: las flechas de semana, «Hoy» y el + miden 44 px también en escritorio', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-06-17T14:00:00'))
    await page.goto('/meals')
    await page.getByRole('button', { name: 'Semana siguiente' }).click()
    for (const nombre of ['Semana anterior', 'Semana siguiente', 'Hoy', 'Añadir comida']) {
      const caja = await page.getByRole('button', { name: nombre, exact: true }).boundingBox()
      expect(caja!.width, nombre).toBeGreaterThanOrEqual(44)
      expect(caja!.height, nombre).toBeGreaterThanOrEqual(44)
    }
  })

  // El menú de la semana también como **listado** (24-12-2026): a la derecha de la rejilla a 1440 px, debajo a 1280, con los
  // platos enteros y solo las franjas que tienen algo. Tocar una comida la edita.
  test('Comidas: el menú en lista va a la derecha de la rejilla a 1440 px y debajo a 1280', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-06-17T14:00:00'))
    await page.goto('/meals')
    const lista = page.getByRole('region', { name: 'El menú de la semana en lista' })
    await expect(lista).toBeVisible()
    await expect(lista.getByRole('heading', { level: 3 })).toHaveCount(7)
    // Hoy tiene comidas en la demo: salen con su franja y el plato entero, y los días sin nada dicen «Sin menú».
    await expect(lista.getByRole('heading', { level: 3 }).first()).toContainText('Miércoles 17')
    // El nombre del día es `NombreDelDia`, el mismo de la semana del móvil: hoy lleva «Hoy» detrás y en salmón (`hoy-strong`); los demás, no.
    await expect(lista.getByRole('heading', { level: 3 }).first()).toHaveText(/^Miércoles 17\s*Hoy$/)
    await expect(lista.getByRole('heading', { level: 3 }).first()).toHaveCSS('color', 'rgb(138, 74, 55)')
    // Y la cabecera de hoy, sobre el fondo salmón de la rejilla y de la semana del móvil (`bg-hoy`), no sobre el verde
    // de lo que se pulsa, que es lo que llevaba hasta el 27-12-2026.
    await expect(lista.getByRole('heading', { level: 3 }).first()).toHaveCSS('background-color', 'rgb(243, 226, 219)')
    await expect(lista.getByRole('heading', { level: 3 }).nth(1)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    // Con las esquinas de arriba de la tarjeta (16 px menos su borde): cuadrado, el salmón las tapaba (28-12-2026).
    await expect(lista.getByRole('heading', { level: 3 }).first()).toHaveCSS('border-top-left-radius', '15px')
    await expect(lista.getByRole('heading', { level: 3 }).first()).toHaveCSS('border-top-right-radius', '15px')
    await expect(lista.getByRole('heading', { level: 3 }).nth(1)).toHaveText('Jueves 18')
    await expect(lista.getByText('Pollo al horno con patatas')).toBeVisible()
    await expect(lista.getByText('Sin menú').first()).toBeVisible()

    const rejilla = await medirRejilla(page)
    const l = (await lista.boundingBox())!
    expect(rejilla, 'la rejilla de ocho columnas').not.toBeNull()
    const caja = (await page.locator('[class*="grid-cols-[124px"]').first().boundingBox())!
    expect(l.x, 'a la derecha de la rejilla').toBeGreaterThanOrEqual(caja.x + caja.width - 1)
    expect(l.width, 'una sola columna de unos 320 px').toBeLessThanOrEqual(330)
    expect(rejilla!.scroll, 'la rejilla sigue entrando sin arrastrar').toBeLessThanOrEqual(rejilla!.ancho + 1)

    // Tocar una comida de la lista abre su formulario de edición.
    await lista.getByRole('button', { name: /Pollo al horno con patatas/ }).click()
    await expect(page.getByRole('dialog', { name: 'Editar comida' })).toBeVisible()
    await page.keyboard.press('Escape')

    // A 1280 px la rejilla no deja sitio: la lista baja debajo, sin desbordar.
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.waitForTimeout(300)
    const abajo = (await lista.boundingBox())!
    const rej = (await page.locator('[class*="grid-cols-[124px"]').first().boundingBox())!
    expect(abajo.y, 'debajo de la rejilla').toBeGreaterThanOrEqual(rej.y + rej.height - 1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  // El trio de vistas de escritorio. La semana en columnas no existe en móvil
  // —a 390 px cada columna son ~45 px— así que este es el único sitio donde se
  // puede comprobar que el eje de horas se pinta y que sus bloques se abren.
  test('las vistas Día, Semana y Mes enseñan cada una lo suyo', async ({ page }) => {
    const hoy = new Date()
    const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`

    await page.goto('/calendar')
    await page.waitForTimeout(900)
    await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
    await page.locator('#event-title').fill('Pediatra Ana')
    await page.locator('#event-date').fill(iso)
    await page.locator('#event-start').fill('09:30')
    await page.locator('#event-end').fill('10:15')
    await page.locator(GUARDAR_EVENTO).click()
    await page.waitForTimeout(700)

    // Semana: siete columnas de día y el eje de horas con su bloque.
    await page.getByRole('button', { name: 'Semana', exact: true }).click()
    await page.waitForTimeout(500)
    for (const dia of ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']) {
      await expect(page.getByText(dia, { exact: true })).toBeVisible()
    }
    const bloque = page.getByRole('button', { name: '09:30 Pediatra Ana' })
    await expect(bloque).toHaveCount(1)

    // Y el bloque abre su evento, que es lo que se espera de un calendario.
    await bloque.click()
    await expect(page.getByRole('dialog', { name: 'Editar lo apuntado' })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)

    // Día: una sola columna, con el nombre del día entero y no abreviado.
    await page.getByRole('button', { name: 'Día', exact: true }).click()
    await page.waitForTimeout(500)
    await expect(page.getByRole('button', { name: '09:30 Pediatra Ana' })).toHaveCount(1)
    await expect(page.getByText('Sáb', { exact: true })).toHaveCount(0)

    // Mes: vuelve la rejilla y con ella la agenda de al lado, que el eje no lleva.
    await page.getByRole('button', { name: 'Mes', exact: true }).click()
    await page.waitForTimeout(500)
    await expect(page.getByPlaceholder('Buscar…')).toBeVisible()
  })

  // Una ausencia se marca con una franja debajo del número, en su fila reservada,
  // discontinua si es un descanso. La celda **no** se tiñe: la trama es de la
  // casa entera (finde y festivos), no de una persona.
  test('una ausencia pone su franja en la celda del mes', async ({ page }) => {
    await page.goto('/calendar')
    await page.waitForTimeout(900)
    await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
    await page.locator('#event-kind').selectOption('descanso')
    await page.locator('#event-date').fill('2026-08-11')
    await page.locator('#event-end-date').fill('2026-08-12')
    // `exact`: la pastilla del filtro de personas se llama "Esconder lo de
    // María" y sin él el nombre casa con las dos. Dentro del sheet: el de las tareas,
    // cerrado, también lleva a María.
    await page.getByRole('dialog', { name: 'Apuntar en el calendario' }).getByRole('button', { name: 'María', exact: true }).click()
    await page.locator(GUARDAR_EVENTO).click()
    await page.waitForTimeout(700)

    // Los dos días del rango quedan marcados, cada uno con su franja.
    const celda = page.locator('[aria-pressed][aria-label*="María descansa"]')
    await expect(celda).toHaveCount(2)
    await expect(page.locator('.franja-ausencia')).toHaveCount(2)
    await expect(page.locator('.franja-ausencia.franja-descanso')).toHaveCount(2)

    // Y no se tiñen: el 11 y el 12 de agosto de 2026 son martes y miércoles.
    await expect(page.locator('.dia-libre').filter({ has: celda })).toHaveCount(0)

    // Y en "Vacaciones y descansos" sale una sola fila, aunque sean dos días. El
    // bloque nace plegado: hasta que no se abre, solo se ve el título.
    await expect(page.getByRole('button', { name: /^Editar [^:]*: María descansa/ })).toHaveCount(0)
    await abrirBloque(page, 'Vacaciones y descansos')
    await expect(page.getByRole('button', { name: /^Editar [^:]*: María descansa/ })).toHaveCount(1)
  })

  // Un festivo se apunta como los otros tres tipos y se pinta en la celda con su
  // nombre. En gris y no en la paleta: no es de nadie, y darle el amarillo de
  // "Familia" lo confundiría con unas vacaciones de todos.
  test('un festivo se apunta y se nombra en la celda', async ({ page }) => {
    await page.goto('/calendar')
    await page.waitForTimeout(900)
    await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
    await page.locator('#event-kind').selectOption('festivo')

    // Como en vacaciones y descansos: días completos, dos fechas y sin horas.
    await expect(page.locator('#event-end-date')).toBeVisible()
    await expect(page.locator('#event-start')).toHaveCount(0)

    await page.locator('#event-title').fill('Hispanidad')
    await page.locator('#event-date').fill('2026-08-12')
    await page.locator('#event-end-date').fill('2026-08-12')
    await page.locator(GUARDAR_EVENTO).click()
    await page.waitForTimeout(700)

    const celda = page.locator('[aria-pressed][aria-label*="12 de agosto"]')
    await expect(celda.getByText('Hispanidad', { exact: true })).toHaveCount(1)
  })

  // El título es opcional, como en los otros dos de rango. Pero un festivo sin
  // nombre propio **no escribe nada en la celda**: de que el día es festivo ya
  // avisa la trama, y poner "FESTIVO" encima sería decirlo dos veces gastando la
  // única línea de texto que tiene la celda.
  test('un festivo sin nombre propio no escribe nada en la celda', async ({ page }) => {
    await page.goto('/calendar')
    await page.waitForTimeout(900)
    await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
    await page.locator('#event-kind').selectOption('festivo')
    await page.locator('#event-date').fill('2026-08-19')
    await page.locator('#event-end-date').fill('2026-08-19')
    await page.locator(GUARDAR_EVENTO).click()
    await page.waitForTimeout(700)

    const celda = page.locator('[aria-pressed][aria-label*="19 de agosto"]')
    await expect(celda.getByText('Festivo', { exact: true })).toHaveCount(0)

    // Pero el día sí queda marcado como día libre, que es lo que tenía que pasar.
    await expect(page.locator('.dia-libre').filter({ has: celda })).toHaveCount(1)
  })

  // Elegir un día en la rejilla tiene que contestar **también en escritorio**.
  // El panel del día nació con `lg:hidden` el 28-08-2026 dando por hecho que
  // aquí no hacía falta —la celda escribe títulos y la agenda está al lado—, y
  // era falso: la agenda arranca en hoy y solo pinta días con algo, así que
  // elegir el 19 mirando el 28 pintaba el número de verde y no pasaba nada más.
  test('elegir un día enseña qué hay ese día, también en escritorio', async ({ page }) => {
    await page.goto('/calendar')
    await page.waitForTimeout(900)
    await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
    await page.locator('#event-title').fill('Revisión del coche')
    await page.locator('#event-date').fill('2026-08-18')
    await page.locator('#event-start').fill('10:30')
    await page.locator(GUARDAR_EVENTO).click()
    await page.waitForTimeout(700)

    const panel = page.getByRole('region', { name: /Qué hay el 18 de agosto/ })
    await expect(panel).toBeVisible()
    await expect(panel).toContainText('Revisión del coche')

    // El panel no lleva botón de apuntar (26-10-2026): repetía el `+` de la cabecera.
    await expect(panel.getByRole('button', { name: /Apuntar algo/ })).toHaveCount(0)

    // Y un día vacío también contesta, que es la mitad que faltaba: sin esto,
    // elegir un día sin nada se lee igual que un fallo.
    await page.locator('[aria-pressed][aria-label*="19 de agosto"]').click()
    const vacio = page.getByRole('region', { name: /Qué hay el 19 de agosto/ })
    await expect(vacio).toContainText('Nada apuntado')
  })

  // En escritorio el botón del día solo ocupa la fila del número y la casilla mide más de 100 px: un clic
  // en el hueco de abajo no hacía nada (28-12-2026). Ahora elige el día, sin que el hueco sea otro botón.
  test('un clic en el hueco de la casilla del mes elige el día', async ({ page }) => {
    const hoy = new Date()
    // Un día del mes que no sea hoy (hoy, sin elegir otro, no abre el panel en escritorio).
    const dia = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() === 15 ? 16 : 15)
    const mes = dia.toLocaleDateString('es-ES', { month: 'long' })

    await page.goto('/calendar')
    await page.waitForTimeout(900)
    const boton = page.locator(`[aria-pressed][aria-label*=", ${dia.getDate()} de ${mes}"]`)
    await expect(boton).toHaveAttribute('aria-pressed', 'false')

    // La casilla es el padre del botón; se pulsa cerca de su borde de abajo, lejos del número.
    const casilla = boton.locator('..')
    const caja = await casilla.boundingBox()
    const delBoton = await boton.boundingBox()
    expect(caja && delBoton && caja.height - delBoton.height).toBeGreaterThan(30)
    await casilla.click({ position: { x: caja!.width / 2, y: caja!.height - 8 } })

    await expect(boton).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('region', { name: `Qué hay el ${dia.getDate()} de ${mes}` })).toBeVisible()
  })

  // El tope de ancho de las vistas con eje iba en la caja de toda la pantalla y se llevaba la cabecera:
  // el selector de vista y el `+` saltaban ~90 px al pasar de Mes a Semana (28-12-2026).
  test('la cabecera del calendario no se mueve al cambiar de vista', async ({ page }) => {
    await page.goto('/calendar')
    await page.waitForTimeout(900)
    const cabecera = page.locator('[data-cabecera-calendario]')
    const mas = cabecera.getByRole('button', { name: 'Apuntar algo' })
    const enMes = await mas.boundingBox()
    for (const vista of ['Semana', 'Día', 'Mes']) {
      await cabecera.getByRole('button', { name: vista, exact: true }).click()
      expect((await mas.boundingBox())?.x, vista).toBe(enMes?.x)
    }
  })

  test('la sección donde estás se marca en la barra lateral', async ({ page }) => {
    await page.goto('/meals')
    await page.waitForTimeout(800)
    const lateral = page.getByRole('navigation', { name: 'Secciones' })
    await expect(lateral.getByRole('link', { name: 'Comidas' })).toHaveAttribute('aria-current', 'page')
    await expect(lateral.getByRole('link', { name: 'Inicio' })).not.toHaveAttribute('aria-current', 'page')
  })

  test('en Comidas se ven los siete días sin arrastrar la rejilla', async ({ page }) => {
    await page.goto('/meals')
    await page.waitForTimeout(800)

    // Un botón "Copiar" por día: si están los siete, están las siete columnas.
    await expect(page.getByRole('button', { name: /^Copiar menú del/ })).toHaveCount(7)

    // Y la rejilla entra en su caja: con la barra lateral quitando 224 px, el
    // mínimo de 860 px se salía y había que arrastrar donde sobra sitio.
    const medidas = await medirRejilla(page)
    expect(medidas, 'no se encontró la rejilla de ocho columnas').not.toBeNull()
    expect(medidas!.primeraColumna, 'en lg las columnas van apretadas').toBe('124px')
    expect(medidas!.scroll, 'la rejilla de comidas se arrastra en horizontal').toBeLessThanOrEqual(medidas!.ancho + 1)

    // Y el nombre de cada franja cabe en su columna (28-12-2026): a 112 px, «Desayuno» no se podía partir y
    // cruzaba la raya hasta el miércoles. Se mide el texto entero (`scrollWidth`), no la caja, que se encoge.
    const fuera = await page.evaluate(() => [...document.querySelectorAll('div.sticky.left-0.z-10')].flatMap(celda => {
      const nombre = celda.querySelector('p')
      if (!nombre) return []
      const caja = celda.getBoundingClientRect()
      const limite = caja.right - parseFloat(getComputedStyle(celda).paddingRight)
      const sobra = limite - (nombre.getBoundingClientRect().left + nombre.scrollWidth)
      return sobra < -0.5 ? [`${nombre.textContent} (${sobra.toFixed(1)} px)`] : []
    }))
    expect(fuera, 'franjas cuyo nombre no cabe en su columna').toEqual([])
  })

  test('en Tareas las pendientes van en dos columnas', async ({ page }) => {
    await page.goto('/tasks')
    await page.waitForTimeout(800)

    expect(await columnasDeSeccion(page, 'Pendientes'), 'Pendientes no está en dos columnas').toBe(2)

    // La cabecera de la sección ocupa las dos, para que el recuento no se quede
    // colgando encima de una sola columna.
    const cabeceraAncha = await page.evaluate(() => {
      const h = [...document.querySelectorAll('h2')].find(x => x.textContent?.trim() === 'Pendientes')
      const seccion = h?.closest('section')
      if (!h || !seccion) return false
      return h.parentElement!.getBoundingClientRect().width > seccion.getBoundingClientRect().width * 0.9
    })
    expect(cabeceraAncha, 'la cabecera de Pendientes no ocupa el ancho').toBe(true)
  })

  // A 1440 px estamos por encima de `xl` (1280), así que toca la de tres.
  test('en Listas las tarjetas van en rejilla', async ({ page }) => {
    await page.goto('/lists')
    await page.waitForTimeout(800)
    expect(await columnasDeTarjetas(page), 'las listas no están en rejilla').toBe(3)
  })

  test('al abrir una lista, ocupa más que la columna de móvil', async ({ page }) => {
    await page.goto('/lists')
    await page.waitForTimeout(800)
    await page.getByText('Farmacia').first().click()
    await page.waitForTimeout(500)

    const ancho = await page.evaluate(() => {
      const caja = document.querySelector('main h1')?.closest('.flex.flex-col.h-full')?.parentElement
      return caja ? getComputedStyle(caja).maxWidth : ''
    })
    // `lg:max-w-3xl` = 48rem. En móvil son 32rem (`max-w-lg`).
    expect(ancho).toBe('768px')
  })

  test('en Documentos las tarjetas van en rejilla', async ({ page }) => {
    await page.goto('/docs')
    await page.waitForTimeout(800)
    expect(await columnasDeTarjetas(page), 'los documentos no están en rejilla').toBe(3)
  })

  // Los filtros son las categorías que tienen algo, así que cuántos hay depende
  // de lo que la familia haya guardado. Lo que se prueba es que, sean los que
  // sean, se reparten en varias líneas (`flex-wrap`) en vez de arrastrarse.
  test('los filtros de Documentos no se arrastran, se reparten en varias líneas', async ({ page }) => {
    await page.goto('/docs')
    await page.waitForTimeout(800)

    const filtros = page.getByRole('button', { name: 'Todos' })
    const medidas = await filtros.evaluate(el => {
      const caja = el.parentElement!
      return { scroll: caja.scrollWidth, ancho: caja.clientWidth }
    })
    expect(medidas.scroll, 'la fila de filtros se arrastra en horizontal').toBeLessThanOrEqual(medidas.ancho + 1)
  })

  for (const ruta of RUTAS) {
    test(`sin desbordamiento horizontal en ${ruta} a 1440 px`, async ({ page }) => {
      await page.goto(ruta)
      await page.waitForTimeout(700)

      const desborde = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        ancho: document.documentElement.clientWidth,
        culpables: [...document.querySelectorAll('*')]
          .filter(el => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
          .slice(0, 5)
          .map(el => `${el.tagName.toLowerCase()}.${(el.className || '').toString().slice(0, 60)}`),
      }))

      expect(desborde.scroll, `Se sale del ancho en ${ruta}: ${desborde.culpables.join(' | ')}`)
        .toBeLessThanOrEqual(desborde.ancho + 1)
    })
  }
})

// Un píxel por debajo del corte: aquí no ha cambiado nada y tiene que seguir
// mandando la barra de abajo.
test.describe('justo por debajo de lg, a 1023 px', () => {
  test.use({ viewport: { width: 1023, height: 900 }, isMobile: false, hasTouch: false })

  test('la portada apila el producto y mantiene accesible el registro por debajo de lg', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(800)

    const titular = (await page.getByRole('heading', { level: 1 }).boundingBox())!
    const captura = (await page.getByRole('img', { name: /Pantalla de Inicio/ }).boundingBox())!
    expect(captura.y).toBeGreaterThan(titular.y + titular.height)
    await page.getByRole('link', { name: 'Crear mi familia', exact: true }).first().click()
    await expect(page.locator('#entrar').getByText('Crea tu cuenta', { exact: true })).toBeInViewport()
  })

  test('sigue la barra de abajo y no aparece la lateral', async ({ page }) => {
    await page.goto('/meals')
    await page.waitForTimeout(800)

    await expect(page.locator(BARRA_ABAJO)).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeHidden()
  })

  test('en Tareas las pendientes siguen en una sola columna', async ({ page }) => {
    await page.goto('/tasks')
    await page.waitForTimeout(800)
    expect(await columnasDeSeccion(page, 'Pendientes'), 'la rejilla de dos columnas se ha colado por debajo de lg').toBe(0)
  })

  test('las tarjetas de Listas siguen en una sola columna', async ({ page }) => {
    await page.goto('/lists')
    await page.waitForTimeout(800)
    expect(await columnasDeTarjetas(page), 'la rejilla de Listas se ha colado por debajo de lg').toBe(0)
  })

  test('una lista abierta conserva el ancho de móvil', async ({ page }) => {
    await page.goto('/lists')
    await page.waitForTimeout(800)
    await page.getByText('Farmacia').first().click()
    await page.waitForTimeout(500)

    const ancho = await page.evaluate(() => {
      const caja = document.querySelector('main h1')?.closest('.flex.flex-col.h-full')?.parentElement
      return caja ? getComputedStyle(caja).maxWidth : ''
    })
    expect(ancho).toBe('512px')
  })

  test('las tarjetas de Documentos siguen en una sola columna', async ({ page }) => {
    await page.goto('/docs')
    await page.waitForTimeout(800)
    expect(await columnasDeTarjetas(page), 'la rejilla de Documentos se ha colado por debajo de lg').toBe(0)
  })

  // Por debajo de `lg`, Ajustes no tiene columna ni pestañas: es el índice de
  // secciones, y el contenido solo aparece al entrar en una. Lo que se vigila
  // aquí es que la columna de escritorio no se cuele un píxel antes de tiempo.
  test('en Ajustes sigue mandando el índice de secciones y no la columna', async ({ page }) => {
    await page.goto('/settings')
    await page.waitForTimeout(800)

    await expect(
      page.getByRole('tablist', { name: 'Secciones de ajustes' }),
      'la columna de pestañas de Ajustes se ha colado por debajo de lg',
    ).toBeHidden()
    await expect(page.getByRole('navigation', { name: 'Secciones de ajustes' })).toBeVisible()
    await expect(page.locator('#panel-familia')).toBeHidden()

    await page.getByRole('link', { name: 'Familia' }).click()
    await page.waitForTimeout(500)
    await expect(page.locator('#panel-familia')).toBeVisible()
    // Dentro de `main`: el menú "Más" lleva otro enlace a Ajustes, en un sheet
    // cerrado que cuelga del `body`.
    await expect(page.locator('main').getByRole('link', { name: 'Ajustes' })).toBeVisible()
  })

  test('en Comidas sigue la semana en vertical y no la rejilla', async ({ page }) => {
    await page.goto('/meals')
    await page.waitForTimeout(800)

    // Comidas cambiaba en `md` y era la única pantalla que se adelantaba al
    // corte: de 768 a 1023 px se ponía la rejilla ancha con la barra de abajo
    // todavía puesta, sin `ViewHeader` y sin la pestaña "Hoy". Aquí se
    // comprueba por los dos lados, cada uno con algo que solo existe en su
    // bloque: las pestañas son del de móvil y la navegación de semana, del de
    // escritorio, que es el que envuelve la rejilla.
    //
    // "Hoy" va con `exact`: la tarjeta del día de `WeekList` también lo dice.
    await expect(page.getByRole('button', { name: 'Hoy', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Semana anterior' })).toBeHidden()

    expect(
      await medirRejilla(page),
      'la rejilla de comidas se ha colado por debajo de lg',
    ).toBeNull()
  })
})
