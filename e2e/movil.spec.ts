import { test, expect, type Page } from '@playwright/test'
import { elegirVista } from './vistas'
import { db } from '../src/lib/store/db'

// En cada ruta se comprueban el ancho, los diálogos cerrados y los dos mínimos
// de toque en la misma visita a 390×844. Los estados que requieren abrir un
// diálogo o cambiar de vista se prueban aparte.

// La barra de la página de inicio pública lleva la marca y los dos botones de
// cuenta en una sola fila, que es justo lo que se sale a 390 px si crece.
const RUTAS = ['/', '/privacidad', '/terminos', '/borrar-cuenta', '/home', '/calendar', '/tasks', '/lists', '/meals', '/finances', '/finances/importar', '/notes', '/docs', '/birthdays', '/settings']

const MINIMO_TOQUE = 24
const MINIMO_COMODO = 44

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

test('Inicio destaca el siguiente plan y permite desplegar el menú del día', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-17T14:00:00'))
  await page.goto('/home')

  const siguiente = page.getByRole('button', { name: /Próximo plan: Reunión de vecinos/ })
  await expect(siguiente).toBeInViewport()
  await expect(page.getByRole('button', { name: /Próximo plan: Pediatra de Cris/ })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Tareas de hoy' })).toBeVisible()
  // La semana asoma en la primera pantalla (24-12-2026): el título de «Esta semana» queda por encima de la barra de abajo.
  // Antes era el de «Listas de casa»; ahora lo que viene va justo debajo de lo de hoy y la compra baja detrás.
  await expect.poll(async () => {
    const semana = await page.getByRole('heading', { name: 'Esta semana' }).boundingBox()
    const barra = await page.getByRole('navigation').filter({
      has: page.getByRole('button', { name: 'Más', exact: true }),
    }).boundingBox()
    return !!semana && !!barra && semana.y + semana.height <= barra.y
  }).toBe(true)

  await expect(page.getByRole('heading', { name: 'Comidas' })).toBeVisible()
  await expect(page.getByText('Pollo al horno con patatas', { exact: true })).toBeVisible()
  await expect(page.getByText('Tortilla francesa y sopa', { exact: true })).toBeVisible()
  const desayuno = page.getByText('Tostadas y café', { exact: true })
  await expect(desayuno).toBeHidden()

  const desplegar = page.getByRole('button', { name: 'Ver el resto de hoy' })
  await expect(desplegar).toHaveAttribute('aria-expanded', 'false')
  expect((await desplegar.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await desplegar.click()
  await expect(desayuno).toBeVisible()
  const plegar = page.getByRole('button', { name: 'Plegar el menú de hoy' })
  await expect(plegar).toHaveAttribute('aria-expanded', 'true')
  await plegar.click()
  await expect(desayuno).toBeHidden()
})

test('Inicio pliega los planes al terminar el último y mantiene los de todo el día', async ({ page }) => {
  const planDeDia = {
    ...db.events[0],
    id: 'todo-el-dia',
    title: 'Recogida solidaria',
    start_at: '2026-06-17T00:00:00',
    end_at: null,
    all_day: true,
  }
  await page.addInitScript(eventos => {
    localStorage.setItem('farpi_store_v1', JSON.stringify({ _v: 20, events: eventos }))
  }, [...db.events, planDeDia])
  await page.clock.setFixedTime(new Date('2026-06-17T19:00:00'))
  await page.goto('/home')

  const reunion = page.getByRole('button', { name: /Reunión de vecinos/ })
  const todoElDia = page.getByRole('button', { name: /Recogida solidaria/ })
  const abrir = page.getByRole('button', { name: 'Ver los 2 planes terminados' })
  // La reunión empieza a las 18:30 y, sin hora de fin, dura 45 minutos.
  await expect(reunion).toBeVisible()
  await expect(abrir).toBeHidden()

  await page.clock.setFixedTime(new Date('2026-06-17T20:00:00'))
  await page.reload()
  await expect(abrir).toHaveAttribute('aria-expanded', 'false')
  expect((await abrir.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await expect(reunion).toBeHidden()
  await expect(todoElDia).toBeVisible()

  await abrir.click()
  await expect(reunion).toBeVisible()
  const plegar = page.getByRole('button', { name: 'Plegar planes terminados' })
  await expect(plegar).toHaveAttribute('aria-expanded', 'true')
  await plegar.click()
  await expect(reunion).toBeHidden()
  await expect(todoElDia).toBeVisible()
})

test('la barra indica la sección activa y el resumen de Farmacia se lee entero', async ({ page }) => {
  await page.goto('/home')
  const barra = page.getByRole('navigation').filter({ has: page.getByRole('button', { name: 'Más', exact: true }) })
  const inicio = barra.getByRole('link', { name: 'Inicio' })
  const listas = barra.getByRole('link', { name: 'Listas' })
  await expect(inicio).toHaveAttribute('aria-current', 'page')
  await listas.click()
  await expect(listas).toHaveAttribute('aria-current', 'page')
  await expect(inicio).not.toHaveAttribute('aria-current', 'page')
  await expect(barra.locator('[aria-current="page"]')).toHaveCount(1)

  const resumen = page.getByRole('button', { name: /Farmacia/ })
    .getByText('Hace falta: Suero fisiológico monodosis, Vitamina de Cris', { exact: true })
  await expect(resumen).toBeVisible()
  expect(await resumen.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true)
})

for (const ruta of RUTAS) {
  test(`comprobaciones de móvil en ${ruta} a 390 px`, async ({ page }) => {
    await page.goto(ruta)
    // La cabecera de la pantalla aparece en cuanto se retira el esqueleto.
    // Las fuentes también pueden cambiar las medidas de las filas y botones.
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await page.evaluate(async () => { await document.fonts.ready })

    await test.step('La pantalla cabe a lo ancho', async () => {
      const desborde = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        ancho: document.documentElement.clientWidth,
        culpables: [...document.querySelectorAll('*')]
          .filter(el => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
          .slice(0, 5)
          .map(el => `${el.tagName.toLowerCase()}.${(el.className || '').toString().slice(0, 60)}`),
      }))
      expect.soft(desborde.scroll, `Se sale del ancho en ${ruta}: ${desborde.culpables.join(' | ')}`)
        .toBeLessThanOrEqual(desborde.ancho + 1)
    })

    // Un margen de `space-y-*` puede subir el ancla de un diálogo cerrado
    // aunque la pantalla que lo contiene quepa a lo ancho.
    await test.step('Los diálogos cerrados quedan debajo de la pantalla', async () => {
      const asoman = await page.evaluate(() => {
        const alto = window.innerHeight
        return [...document.querySelectorAll('[role="dialog"][inert]')]
          .map(el => ({
            titulo: el.querySelector('h3')?.textContent ?? el.tagName,
            asoma: Math.round(alto - el.getBoundingClientRect().top),
          }))
          .filter(x => x.asoma > 0)
      })
      expect.soft(asoman, `Sheets cerrados asomando en ${ruta}: ${asoman.map(x => `${x.titulo} (${x.asoma}px)`).join(', ')}`)
        .toEqual([])
    })

    for (const minimo of [MINIMO_TOQUE, MINIMO_COMODO]) {
      await test.step(`Los controles llegan a ${minimo} px`, async () => {
        const cortos = await controlesCortos(page, 'body', minimo)
        expect.soft(cortos, `Controles por debajo de ${minimo}px en ${ruta}`).toEqual([])
      })
    }
  })
}

// La rejilla es la vista con más elementos por píxel de la app
// —42 celdas en 390 px—, así que se comprueba explícitamente.
test('el mes del calendario cabe y se puede tocar a 390 px', async ({ page }) => {
  await page.goto('/calendar')
  await page.waitForTimeout(900)
  // El mes es la vista de partida, pero se pide igualmente: el test mide celdas de
  // día y no debe depender de cuál sea el valor por defecto hoy.
  await elegirVista(page, 'Mes')
  await page.waitForTimeout(400)

  const medidas = await page.evaluate(minimo => {
    const interactivos = [...document.querySelectorAll('button, a[href], input, select, textarea')]
    return {
      scroll: document.documentElement.scrollWidth,
      ancho: document.documentElement.clientWidth,
      pequenos: interactivos
        .filter(el => {
          const r = el.getBoundingClientRect()
          if (r.width === 0 || r.height === 0) return false
          if (el.closest('[inert]')) return false
          return r.width < minimo || r.height < minimo
        })
        .slice(0, 8)
        .map(el => {
          const r = el.getBoundingClientRect()
          const texto = el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 30) || el.tagName
          return `${texto} (${Math.round(r.width)}×${Math.round(r.height)})`
        }),
    }
  }, MINIMO_TOQUE)

  expect(medidas.scroll, 'El mes del calendario se sale del ancho').toBeLessThanOrEqual(medidas.ancho + 1)
  expect(medidas.pequenos, `Controles por debajo de ${MINIMO_TOQUE}px en el mes`).toEqual([])
})

// El botón "Hoy" solo existe cuando lo que se mira no contiene hoy, así que el
// test de arriba —que abre el calendario en el mes actual— no llega a verlo
// nunca. Y entra en la fila más apretada de la app: a 390 px comparte línea con
// dos flechas, el título, el selector de vista y el `+`.
test('con el botón «Hoy» puesto, la cabecera del calendario sigue cabiendo a 390 px', async ({ page }) => {
  await page.goto('/calendar')
  await page.waitForTimeout(900)
  await elegirVista(page, 'Mes')

  // Un mes adelante: es lo que hace aparecer el botón.
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await page.waitForTimeout(400)

  const hoy = page.getByRole('button', { name: 'Hoy', exact: true })
  await expect(hoy).toBeVisible()

  const caja = await hoy.boundingBox()
  expect(caja!.width, 'El botón «Hoy» es más estrecho que el mínimo de toque').toBeGreaterThanOrEqual(MINIMO_TOQUE)
  expect(caja!.height, 'El botón «Hoy» es más bajo que el mínimo de toque').toBeGreaterThanOrEqual(MINIMO_TOQUE)

  const desborde = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    ancho: document.documentElement.clientWidth,
  }))
  expect(desborde.scroll, 'La cabecera con «Hoy» se sale del ancho').toBeLessThanOrEqual(desborde.ancho + 1)

  // Y el título se lee entero, que es lo que el desborde no cazaba: `truncate`
  // recorta por dentro sin sacar un píxel de la pantalla, así que la fila cabía
  // mientras ponía "Agosto …" —sin el año, justo cuando te has ido del mes de
  // hoy y el año es la mitad de la respuesta—. Se mira el elemento y no el
  // texto: es el navegador quien dice si lo que pinta cabe en su caja.
  const titulo = await page.evaluate(() => {
    const h = document.querySelector('main h2')
    return h ? { texto: h.textContent, cabe: h.scrollWidth <= h.clientWidth + 1 } : null
  })
  expect(titulo?.cabe, `El título del mes sale recortado: «${titulo?.texto}»`).toBe(true)

  // Y hace lo que dice: vuelve al mes de hoy, con lo que el botón se va solo.
  await hoy.click()
  await page.waitForTimeout(400)
  await expect(hoy).toHaveCount(0)
})

// La etiqueta «Todo el día» vive en el canal de 56 px del eje de horas, y la tarjeta que lo
// envuelve recorta (`overflow-hidden`) lo que se sale: no hay desborde de página que lo cace, solo
// una «T» menos. Mide 51 px y con el margen de las horas se salía 3 por la izquierda («odo el día»).
// Se mira el texto escrito y no su caja, y en las dos vistas que lo llevan.
test('la etiqueta «Todo el día» del eje cabe entera en su canal', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-17T14:00:00'))
  await page.goto('/calendar')

  const medir = () => page.evaluate(() => {
    const etiqueta = [...document.querySelectorAll('[data-eje] span.relative')].find(s => s.textContent === 'Todo el día')
    if (!etiqueta) return null
    const canal = etiqueta.parentElement!.getBoundingClientRect()
    const texto = document.createRange()
    texto.selectNodeContents(etiqueta)
    const r = texto.getBoundingClientRect()
    return { sobraPorLaIzquierda: r.left - canal.left, sobraPorLaDerecha: canal.right - r.right }
  })

  for (const vista of ['Semana', 'Día'] as const) {
    await elegirVista(page, vista)
    await expect.poll(medir, { message: `«Todo el día» no sale en ${vista}` }).not.toBeNull()
    const m = (await medir())!
    expect(m.sobraPorLaIzquierda, `${vista}: el texto se sale por la izquierda`).toBeGreaterThanOrEqual(1)
    expect(m.sobraPorLaDerecha, `${vista}: el texto se sale por la derecha`).toBeGreaterThanOrEqual(0)
  }
})

// El eje del calendario mide ~1.000 px en el móvil (44 px por hora) y la página se desliza. Al abrirlo
// con hoy dentro, baja hasta dejar la línea de «ahora» como mucho al 55 % de la pantalla: a las seis de
// la tarde caía justo detrás de la barra de abajo. Solo baja: por la mañana la línea ya se ve y la
// página se queda arriba, con la cabecera de los días y su tiempo.
test.describe('el eje del calendario arranca en la hora actual', () => {
  const medir = (page: Page) => page.evaluate(() => {
    const linea = document.querySelector('[data-ahora]')?.getBoundingClientRect()
    const barra = [...document.querySelectorAll('nav')].find(n => n.className.includes('fixed bottom-0'))?.getBoundingClientRect()
    return {
      scrollY: window.scrollY,
      maximo: document.scrollingElement!.scrollHeight - window.innerHeight,
      alto: window.innerHeight,
      lineaY: linea ? linea.top : null,
      barraY: barra ? barra.top : 0,
    }
  })

  async function abrir(page: Page, hora: string, vista?: 'Día') {
    await page.clock.setFixedTime(new Date(`2026-06-17T${hora}:00`))
    await page.goto('/calendar')
    if (vista) await elegirVista(page, vista)
    await expect(page.locator('[data-ahora]')).toBeVisible({ timeout: 10_000 }).catch(() => {})
    await page.waitForTimeout(400)
  }

  for (const hora of ['14:00', '18:00', '21:30']) {
    test(`a las ${hora} la línea de ahora se ve, a la vista y por encima de la barra de abajo`, async ({ page }) => {
      await abrir(page, hora)
      const m = await medir(page)
      expect(m.lineaY, 'hay línea de ahora').not.toBeNull()
      expect(m.scrollY, 'la página ha bajado').toBeGreaterThan(0)
      // Dentro de lo que se puede bajar, queda como mucho al 55 % de la pantalla (a las 21:30 no hay más recorrido).
      expect(m.lineaY!, 'no más abajo de lo que se puede').toBeLessThanOrEqual(m.scrollY >= m.maximo - 1 ? m.barraY : m.alto * 0.55 + 1)
      expect(m.lineaY!, 'la línea queda sobre la barra de abajo').toBeLessThan(m.barraY)
    })
  }

  test('por la mañana la página se queda arriba: la línea ya se ve', async ({ page }) => {
    await abrir(page, '08:00')
    const m = await medir(page)
    expect(m.scrollY).toBe(0)
    expect(m.lineaY!).toBeLessThan(m.alto * 0.55)
  })

  test('en la vista Día también arranca en la hora actual', async ({ page }) => {
    await abrir(page, '14:00')
    await elegirVista(page, 'Día')
    await page.waitForTimeout(400)
    const m = await medir(page)
    expect(m.lineaY!).toBeLessThanOrEqual(m.alto * 0.55 + 1)
    expect(m.lineaY!).toBeLessThan(m.barraY)
  })

  test('el minuto que pasa no devuelve la página a la línea si alguien la ha movido', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-06-17T14:00:00') })
    await page.goto('/calendar')
    await expect.poll(async () => (await medir(page)).scrollY).toBeGreaterThan(0)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.clock.runFor(61_000)
    await page.waitForTimeout(300)
    expect((await medir(page)).scrollY).toBe(0)
  })
})

/**
 * Los controles de `raiz` que no llegan al mínimo pedido por alguno de sus dos
 * lados, con el texto y la medida de cada uno para no tener que adivinarlo.
 *
 * Es una función y no otra copia del bucle porque ya no mide solo las rutas: lo
 * que hay dentro de un sheet abierto se mide con esta misma regla, y la regla
 * tiene que ser una.
 */
async function controlesCortos(page: Page, raiz = 'body', minimo = MINIMO_COMODO): Promise<string[]> {
  return page.evaluate(({ minimo, raiz, contarAreaDeToque }) => {
    const dentro = document.querySelector(raiz)
    // Que el sheet no se haya abierto no puede salir como "ningún control corto".
    if (!dentro) return [`no hay ningún ${raiz} en la página`]

    return [...dentro.querySelectorAll('button, a[href], input, select, textarea')]
      .filter(el => {
        const r = el.getBoundingClientRect()
        if (r.width === 0 || r.height === 0) return false
        if (el.closest('[inert]')) return false
        // La excepción que la propia WCAG 2.5.8 llama "inline": un enlace
        // dentro de una frase no se puede agrandar sin romper el renglón del
        // texto que lo rodea. En Farpi es uno: el correo del texto de Omar en
        // la portada. Los enlaces del pie no entran aquí: miden 44 px.
        if (getComputedStyle(el).display === 'inline') return false
        // El mínimo de 24 px se mide en la caja. Para 44 px también cuentan
        // los 8 px que `area-de-toque` añade por cada lado vertical.
        const extra = contarAreaDeToque && el.classList.contains('area-de-toque') ? 16 : 0
        return r.width < minimo || r.height + extra < minimo
      })
      .slice(0, 8)
      .map(el => {
        const r = el.getBoundingClientRect()
        const texto = el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 30) || el.tagName
        return `${texto} (${Math.round(r.width)}×${Math.round(r.height)})`
      })
  }, { minimo, raiz, contarAreaDeToque: minimo === MINIMO_COMODO })
}

// Y lo que hay **dentro de los sheets**, que es donde más se toca y donde el
// bucle de arriba no llegaba nunca: un sheet cerrado es `inert` y el filtro lo
// salta. Así se descubrió el 17-09-2026 que "la app entera llegó a 44 px" era
// verdad de las pantallas y no de los formularios —chips de 30 a 34, rejillas de
// emoji de 36, sugerencias de 28— y por eso esto se mide desde aquí y no a ojo.
const SHEETS = [
  // El menú del `+` de Inicio. `.first()` coge el de la tarjeta, que va antes que el de la cesta.
  { ruta: '/home', boton: 'Apuntar algo', dialogo: '¿Qué quieres apuntar?' },
  { ruta: '/tasks', boton: 'Nueva tarea', dialogo: 'Nueva tarea' },
  { ruta: '/lists', boton: 'Nueva lista', dialogo: 'Nueva lista' },
  { ruta: '/notes', boton: 'Nueva nota', dialogo: 'Nueva nota' },
  { ruta: '/finances', boton: 'Nuevo apunte', dialogo: 'Nuevo apunte' },
  { ruta: '/docs', boton: 'Añadir documento', dialogo: 'Añadir documento' },
  { ruta: '/calendar', boton: 'Apuntar algo', dialogo: 'Apuntar en el calendario' },
  { ruta: '/meals', boton: 'Añadir comida', dialogo: 'Añadir comida' },
]

for (const { ruta, boton, dialogo } of SHEETS) {
  test(`los controles del sheet de ${ruta} llegan a ${MINIMO_COMODO}px`, async ({ page }) => {
    await page.goto(ruta)
    await page.waitForTimeout(900)

    // `.first()`: en calendario y comidas el botón de añadir se repite por día.
    await page.getByRole('button', { name: boton }).first().click()
    await expect(page.getByRole('dialog', { name: dialogo })).toBeVisible()
    await page.waitForTimeout(500)

    const cortos = await controlesCortos(page, '[role="dialog"]:not([inert])')

    expect(cortos, `Controles por debajo de ${MINIMO_COMODO}px en el sheet de ${ruta}`).toEqual([])
  })
}

// La ficha de una persona no se abre desde ningún `+`, así que tampoco entra en
// el bucle de arriba, y es donde viven los dos controles que quedaban cortos: los
// catorce círculos de color (36) y el «Eliminar» de la cabecera (28).
test(`los controles de la ficha de una persona llegan a ${MINIMO_COMODO}px`, async ({ page }) => {
  await page.goto('/settings')
  await page.waitForTimeout(900)
  // En móvil, Ajustes abre en el índice de secciones.
  await page.getByRole('link', { name: /Familia/ }).first().click()
  await page.waitForTimeout(700)

  await page.getByRole('button', { name: /Cris/ }).first().click()
  await expect(page.getByRole('dialog').filter({ hasText: 'Color' }).first()).toBeVisible()
  await page.waitForTimeout(400)

  const cortos = await controlesCortos(page, '[role="dialog"]:not([inert])')

  expect(cortos, `Controles por debajo de ${MINIMO_COMODO}px en la ficha de una persona`).toEqual([])
})

// Lo que solo aparece al pedirlo: los días de la semana del calendario salen
// cuando la repetición es semanal, así que el bucle de arriba tampoco los ve.
test(`los días de una repetición semanal llegan a ${MINIMO_COMODO}px`, async ({ page }) => {
  await page.goto('/calendar')
  await page.waitForTimeout(900)

  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Apuntar en el calendario' })
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: 'Cada semana' }).click()
  await expect(sheet.getByText('Repetir los días')).toBeVisible()
  await page.waitForTimeout(400)

  const cortos = await controlesCortos(page, '[role="dialog"]:not([inert])')

  expect(cortos, `Controles por debajo de ${MINIMO_COMODO}px al repetir cada semana`).toEqual([])
})

// Los dos sitios de Documentos que el bucle de arriba **no puede ver**, y que por
// eso se habían quedado atrás: 42 px el de abrir el archivo y 28 el aspa del
// aviso. Uno vive dentro de un sheet —inerte mientras está cerrado, así que el
// filtro lo salta— y el otro solo aparece al volver de conectar Google Drive,
// con un parámetro en la URL que ninguna ruta de la lista lleva.
//
// Van acotados a Documentos y no a toda la app a propósito: **dentro de los
// sheets del resto de secciones sigue habiendo controles de 28 a 36 px**, casi
// todos de dos componentes compartidos, y subirlos es otro trabajo. La lista
// medida está en docs/project-status.md.
test(`el aviso de vuelta de Drive llega a ${MINIMO_COMODO}px`, async ({ page }) => {
  await page.goto('/docs?drive=ok')
  await page.waitForTimeout(900)

  // Por el texto: en la página hay dos `role="status"`, este y la región viva
  // —vacía— con la que `SaveStatus` cuenta lo que no se ha guardado.
  await expect(page.getByRole('status').filter({ hasText: 'Google Drive conectado' })).toBeVisible()
  // Y se mide la ruta entera, no solo el aviso: con el parámetro puesto es una
  // pantalla más de la app, y nadie más la estaba mirando.
  const cortos = await controlesCortos(page)

  expect(cortos, `Controles por debajo de ${MINIMO_COMODO}px en el aviso de Drive`).toEqual([])
})

test(`los controles del sheet de editar un documento llegan a ${MINIMO_COMODO}px`, async ({ page }) => {
  await page.goto('/docs')
  await page.waitForTimeout(900)

  await page.getByRole('button', { name: /DNI de Carlos/ }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Editar documento' })
  await expect(sheet).toBeVisible()
  await page.waitForTimeout(400)

  const cortos = await controlesCortos(page, '[role="dialog"]:not([inert])')

  expect(cortos, `Controles por debajo de ${MINIMO_COMODO}px al editar un documento`).toEqual([])
})

// Las cuatro pestañas de Finanzas pasaron a ser una barra segmentada el
// 14-09-2026, y lo que esa barra promete es que se ve entera: antes eran cuatro
// píldoras con `overflow-x-auto` y a 390 px la cuarta se quedaba fuera del borde,
// así que «Presupuestos» solo aparecía si a alguien se le ocurría arrastrar. El
// bucle de arriba no lo habría visto nunca: un contenedor que se arrastra no
// desborda la página.
test('las cuatro pestañas de Finanzas caben enteras a 390 px', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(900)

  const barra = page.getByRole('tablist', { name: 'Secciones de finanzas' })
  await expect(barra).toBeVisible()

  // Sin arrastre: lo que se ve es todo lo que hay.
  const medidas = await barra.evaluate(el => ({ scroll: el.scrollWidth, visible: el.clientWidth }))
  expect(medidas.scroll).toBeLessThanOrEqual(medidas.visible)

  for (const nombre of ['Este mes', 'Estadísticas', 'Fijos', 'Presupuestos']) {
    const pestaña = page.getByRole('tab', { name: nombre })
    const caja = await pestaña.boundingBox()
    expect(caja, `falta la pestaña ${nombre}`).not.toBeNull()
    // Dentro de la pantalla y con el nombre sin recortar.
    expect(caja!.x + caja!.width, `${nombre} se sale a la derecha`).toBeLessThanOrEqual(390)
    const recortada = await pestaña.evaluate(el => el.scrollWidth > el.clientWidth)
    expect(recortada, `${nombre} sale recortada`).toBe(false)
  }
})

test('la agenda deja leer y tocar un título largo e indica el cambio de mes por persona', async ({ page }) => {
  const titulo = 'Reunión de vecinos para preparar las obras del portal'
  await page.clock.setFixedTime(new Date('2026-06-17T14:00:00'))
  await page.goto('/calendar')
  await elegirVista(page, 'Agenda')
  await page.getByRole('button', { name: /Reunión de vecinos/ }).click()
  const editor = page.getByRole('dialog', { name: 'Editar lo apuntado' })
  await editor.locator('#event-title').fill(titulo)
  await editor.getByRole('button', { name: 'Guardar cambios', exact: true }).click()
  await expect(editor).toHaveAttribute('inert', '')

  const cita = page.getByRole('button', { name: /Reunión de vecinos para preparar las obras del portal/ })
  const texto = cita.getByText(titulo, { exact: true })
  const caja = await cita.boundingBox()
  expect(caja?.height).toBeGreaterThanOrEqual(44)
  expect(caja?.width).toBeGreaterThanOrEqual(44)
  const lineas = await texto.evaluate(el => ({
    visibles: Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)),
    entero: el.scrollHeight <= el.clientHeight + 1,
  }))
  expect(lineas).toEqual({ visibles: 2, entero: true })

  await page.getByRole('button', { name: 'Por persona', exact: true }).click()
  const familia = page.getByRole('region', { name: 'Familia', exact: true })
  await expect(familia.locator('time[datetime="2026-06-17"]')).toContainText(/jun/i)
  await expect(familia.locator('time[datetime="2026-06-19"] [aria-hidden]')).toHaveText(['19', 'vie'])
  await expect(familia.locator('time[datetime="2026-07-03"]').getByText('jul', { exact: true })).toBeVisible()
})

test('el botón de Agenda propone una fecha del mes visible', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-17T14:00:00'))
  await page.goto('/calendar')
  await elegirVista(page, 'Agenda')

  const apuntar = page.getByRole('button', { name: 'Apuntar algo', exact: true }).first()
  const formulario = page.getByRole('dialog', { name: 'Apuntar en el calendario' })
  const fecha = formulario.getByLabel('Fecha', { exact: true })
  await page.getByRole('button', { name: 'Mes siguiente', exact: true }).click()
  await apuntar.click()
  await expect(fecha).toHaveValue('2026-07-01')
  await formulario.getByRole('button', { name: 'Cerrar', exact: true }).click()

  await elegirVista(page, 'Mes')
  await page.getByRole('button', { name: /, 6 de julio,/ }).click()
  await elegirVista(page, 'Agenda')
  await apuntar.click()
  await expect(fecha).toHaveValue('2026-07-06')
  await formulario.getByRole('button', { name: 'Cerrar', exact: true }).click()

  await page.getByRole('button', { name: 'Mes anterior', exact: true }).click()
  await apuntar.click()
  await expect(fecha).toHaveValue('2026-06-17')
})

test('un plan sin hora se guarda como todo el día y una medianoche escrita conserva su hora', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-17T14:00:00'))
  await page.goto('/calendar')
  await elegirVista(page, 'Agenda')

  const apuntar = page.getByRole('button', { name: 'Apuntar algo', exact: true }).first()
  const formulario = page.getByRole('dialog', { name: 'Apuntar en el calendario' })
  const inicio = formulario.locator('#event-start')
  const guardar = formulario.getByRole('button', { name: 'Apuntar', exact: true })

  await apuntar.click()
  await expect(inicio).toHaveAccessibleDescription('Si dejas la hora vacía, se guardará como «Todo el día».')
  await formulario.getByLabel('Título', { exact: true }).fill('Recogida solidaria')
  await guardar.click()
  await expect(page.getByRole('button', { name: /Todo el día Recogida solidaria/ })).toBeVisible()

  await apuntar.click()
  await formulario.getByLabel('Título', { exact: true }).fill('Llamada de medianoche')
  await inicio.fill('00:00')
  await guardar.click()
  await expect(page.getByRole('button', { name: /00:00 Llamada de medianoche/ })).toBeVisible()

  await page.reload()
  await elegirVista(page, 'Agenda')
  await expect(page.getByRole('button', { name: /Todo el día Recogida solidaria/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /00:00 Llamada de medianoche/ })).toBeVisible()
})

test('la búsqueda global de Agenda pausa las flechas de mes hasta que se limpia', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-17T14:00:00'))
  await page.goto('/calendar')
  await elegirVista(page, 'Agenda')

  const anterior = page.getByRole('button', { name: 'Mes anterior', exact: true })
  const siguiente = page.getByRole('button', { name: 'Mes siguiente', exact: true })
  await siguiente.click()
  await expect(page.getByRole('heading', { name: 'Jul 2026' })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Buscar en el calendario' }).fill('Pediatra')

  await expect(page.getByRole('heading', { name: '1 resultado en todo el calendario' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Pediatra de Cris/ })).toBeVisible()
  await expect(anterior).toBeDisabled()
  await expect(siguiente).toBeDisabled()

  await page.getByRole('button', { name: 'Limpiar búsqueda' }).click()
  await expect(anterior).toBeEnabled()
  await siguiente.click()
  await expect(page.getByRole('heading', { name: 'Ago 2026' })).toBeVisible()
})
