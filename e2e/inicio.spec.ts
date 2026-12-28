import { test, expect, type Page } from '@playwright/test'
import { db } from '../src/lib/store/db'
import { cuandoLlueve, estadoDelTiempo, horasDeDemo, previsionDeDemo, resumenDeLluvia } from '../src/lib/tiempo'
import { es } from '../src/lib/i18n/es'
import { event } from './unit/fixtures'
import { CLAVE_DEMO, sembrarDemo } from './demo'

// Inicio de punta a punta en modo demo (23-12-2026): la cabecera de la app con la fecha
// de hoy, la tarjeta (el tiempo junto al saludo, el `+` a la derecha de la cabecera, y «Siguiente» en la fila de su plan), que «Mañana» suba de noche,
// los tres bloques de hoy en columnas en escritorio, la compra a la vista y apuntar desde el `+`.
//
// El reloj es siempre el miércoles 17 de junio de 2026, que es el día en que está
// sembrada la demo: a las 14:00 el pediatra de las 10:30 ya pasó y la reunión de
// vecinos (18:30) es el siguiente plan.

const HOY = '2026-06-17'
const A_LAS = (hora: string) => new Date(`${HOY}T${hora}:00`)
const DE_HOY = previsionDeDemo(new Date(2026, 5, 17))[0]
const LLUVIA = resumenDeLluvia(horasDeDemo(DE_HOY))!

const conCiudad = () => ({
  families: [{ ...db.families[0], weather_city: 'Madrid', weather_lat: 40.42, weather_lon: -3.7 }],
})

const sinDesbordar = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)

const cuantoQuedaGuardado = (page: Page, tabla: string) =>
  page.evaluate(([clave, t]) => JSON.parse(localStorage.getItem(clave) ?? '{}')[t] ?? [], [CLAVE_DEMO, tabla] as const)

/**
 * Lo que dice cuál es el siguiente plan y cuánto falta, **el que se ve**: en el móvil es una línea bajo el título del
 * propio plan (un `span`); desde `lg`, la línea de la cabecera de la tarjeta (un `p`). Los dos llevan `data-siguiente`
 * y solo uno se ve a cada ancho.
 */
const lineaSiguiente = (page: Page) => page.locator('main [data-siguiente]:visible')

/** La fila de un plan de hoy, el botón que lo abre. */
const filaDelPlan = (page: Page, titulo: string) => page.locator('main li button').filter({ hasText: titulo })

test.describe('en el móvil (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('al pasar la medianoche cambian juntos la cabecera, los planes, las tareas y el menú', async ({ page }) => {
    await page.clock.install({ time: A_LAS('23:55') })
    await page.goto('/home')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inicio: Miércoles, 17 de junio')
    await expect(page.locator('main [data-comida="lunch"]')).toContainText('Pollo al horno')
    await page.clock.fastForward(6 * 60_000)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inicio: Jueves, 18 de junio')
    await expect(page.getByText('Hoy · Jueves 18 de junio', { exact: true })).toBeVisible()
    await expect(filaDelPlan(page, 'Pediatra de Cris')).toHaveCount(0)
    await expect(page.locator('main [data-comida="lunch"]')).toContainText('Lentejas')
    await expect(page.getByText('Atrasada · 17 jun').first()).toBeVisible()
  })

  test('la cesta de un borrador se mantiene al refrescar y, si desaparece, pide elegir otra', async ({ page }) => {
    await page.clock.install({ time: A_LAS('14:00') })
    await page.goto('/home')
    await page.getByRole('button', { name: 'Apuntar algo en Compra' }).click()
    const campo = page.locator('#item-text')
    await campo.fill('Pan de centeno')
    // Otra pestaña termina la compra. El refresco de la demo relee el mismo almacén.
    await page.evaluate(clave => {
      const datos = JSON.parse(localStorage.getItem(clave)!)
      for (const item of datos.listItems) {
        if (item.list_id === 'l1') item.completed = true
      }
      localStorage.setItem(clave, JSON.stringify(datos))
    }, CLAVE_DEMO)
    await page.clock.fastForward(61_000)
    await expect(page.getByRole('button', { name: 'Apuntar algo en Farmacia' })).toBeAttached()
    await expect(page.getByRole('dialog', { name: 'Añadir a Compra' })).toBeVisible()

    await page.evaluate(clave => {
      const datos = JSON.parse(localStorage.getItem(clave)!)
      datos.lists = datos.lists.filter((lista: { id: string }) => lista.id !== 'l1')
      datos.listItems = datos.listItems.filter((item: { list_id: string }) => item.list_id !== 'l1')
      localStorage.setItem(clave, JSON.stringify(datos))
    }, CLAVE_DEMO)
    await page.clock.fastForward(61_000)
    await expect(page.getByText(es.listas.dictado.listaNoDisponible)).toBeVisible()
    const guardar = page.locator('button[type="submit"][form="item-form"]')
    await guardar.click()
    await expect(campo).toHaveValue('Pan de centeno')
    await page.locator('[data-destinos]').getByRole('button', { name: /Casa/ }).click()
    await guardar.click()
    await expect(campo.locator('xpath=ancestor::div[@role="dialog"]')).toHaveAttribute('inert', '')
    const cosas = await cuantoQuedaGuardado(page, 'listItems') as { text: string; list_id: string }[]
    const pan = cosas.filter(c => c.text === 'Pan de centeno')
    expect(pan.map(c => c.list_id)).toEqual([db.lists.find(l => l.name === 'Casa')!.id])
  })

  test('la cabecera de la app dice la fecha de hoy y no «Inicio», y la tarjeta ya no la repite', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')

    // El encabezado conserva el nombre de la pantalla para quien escucha, y la fecha es lo que se ve.
    const titulo = page.getByRole('heading', { level: 1, name: 'Inicio: Miércoles, 17 de junio' })
    await expect(titulo).toBeVisible()
    const nombre = await titulo.locator('.sr-only').boundingBox()
    expect(nombre!.width, '«Inicio» no se ve').toBeLessThanOrEqual(1)
    // **Con el mismo peso que el título de cualquier otra pantalla** (27-12-2026): el mismo color, tamaño y grosor.
    // Más tenue que «Tareas» parecía un subtítulo, y la fecha es el título de Inicio.
    const estilo = () => page.locator('header h1').evaluate(h => {
      const c = getComputedStyle(h)
      return `${c.color} ${c.fontSize} ${c.fontWeight}`
    })
    const estiloDeLaFecha = await estilo()
    await page.goto('/tasks')
    await expect(page.getByRole('heading', { level: 1, name: 'Tareas' })).toBeVisible()
    expect(estiloDeLaFecha, 'la fecha pesa lo mismo que el título de Tareas').toBe(await estilo())
    await page.goto('/home')
    await expect(titulo).toBeVisible()

    // La tarjeta no la repite: la fecha estaba una vez, en la cabecera. Fuera de los sheets cerrados —el de apuntar
    // dice en su pie a qué día va («Se apunta el miércoles 17 de junio»), y no se ve— y de «Esta semana», que desde el
    // 28-12-2026 arranca en hoy y su detalle lleva el rótulo del día como el de cualquier otro («Hoy · Miércoles…»).
    await expect(page.locator('main').getByText('17 de junio').and(page.locator(':not([role="dialog"] *):not(#semana-de-inicio *)'))).toHaveCount(0)
    expect(await sinDesbordar(page)).toBe(true)
  })

  // **Con palabras desde el 27-12-2026**: «Madrid · Máx. 18° · Mín. 14°» y, debajo, «Lluvia posible de 16 a 19 h · Hasta
  // 57 %». Eran cifras y símbolos que no decían de dónde era el tiempo, y el 57 % del día parecía el de esas tres horas.
  // **En su propia fila**, bajo el saludo y el `+`, que sigue a la derecha en la línea del saludo.
  for (const ancho of [440, 390]) {
    test(`a ${ancho} px, el tiempo de hoy dice la ciudad, las temperaturas y cuándo llueve, y el \`+\` cierra la cabecera por la derecha`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 900 })
      await sembrarDemo(page, conCiudad())
      await page.clock.setFixedTime(A_LAS('14:00'))
      await page.goto('/home')

      // El de la cabecera es el primero: la semana de más abajo lleva el suyo en cada celda.
      const tiempo = page.locator(`main [data-tiempo="${HOY}"]`).first()
      await expect(tiempo).toBeVisible()
      await expect(tiempo).toContainText(`Madrid · Máx. ${DE_HOY.max}° · Mín. ${DE_HOY.min}°`)
      const lluvia = tiempo.locator('[data-lluvia-de-hoy]')
      await expect(lluvia).toHaveText(`${es.calendario.tiempo.lluviaPosible(cuandoLlueve(LLUVIA, es.calendario.tiempo)!)} · ${es.calendario.tiempo.hasta(LLUVIA.maxima)}`)
      // La gota delante de la lluvia; el dibujo del estado es un emoji, no un svg.
      await expect(tiempo.locator('svg')).toHaveCount(1)

      const m = await page.evaluate(() => {
        const saludo = [...document.querySelectorAll('main p')].find(p => /^Buenas/.test(p.textContent ?? ''))!.getBoundingClientRect()
        const t = document.querySelector('main [data-tiempo]')!.getBoundingClientRect()
        const temperaturas = document.querySelector('main [data-tiempo] [data-ciudad-del-tiempo]')!.parentElement!.getBoundingClientRect()
        const lluvia = document.querySelector('main [data-tiempo] [data-lluvia-de-hoy]')!
        const porcentaje = [...lluvia.querySelectorAll('span')].find(s => s.textContent?.includes('%'))!.getBoundingClientRect()
        return { saludo, t, temperaturas, lluvia: lluvia.getBoundingClientRect(), porcentaje }
      })
      expect(m.t.top, 'el tiempo, debajo del saludo y no recortado').toBeGreaterThanOrEqual(m.saludo.bottom - 1)
      expect(m.lluvia.top, 'la lluvia, en su renglón, bajo la ciudad y las temperaturas').toBeGreaterThanOrEqual(m.temperaturas.bottom - 1)
      expect(m.porcentaje.height, '«hasta 57 %» no se parte').toBeLessThan(20)
      expect(m.t.right, 'cabe en la tarjeta').toBeLessThanOrEqual(ancho - 16)
      // El `+` (24-12-2026, «da de alta muchas cosas»): en la cabecera de la tarjeta de hoy, a la derecha, en la línea
      // del saludo, y no en el rótulo de «Esta semana». Mide 44×44.
      const mas = page.getByRole('button', { name: 'Apuntar para hoy', exact: true })
      await expect(mas).toHaveCount(1)
      await expect(page.locator('section').filter({ has: page.getByRole('heading', { name: 'Esta semana' }) }).getByRole('button', { name: 'Apuntar para hoy', exact: true })).toHaveCount(0)
      const b = (await mas.boundingBox())!
      expect(b.width).toBeGreaterThanOrEqual(44)
      expect(b.height).toBeGreaterThanOrEqual(44)
      expect(b.x, 'a la derecha del saludo').toBeGreaterThan(m.saludo.right)
      expect(m.t.top, 'el tiempo, en su fila, bajo el `+`').toBeGreaterThanOrEqual(b.y + b.height - 1)
      expect(b.x + b.width, 'cabe en la tarjeta').toBeLessThanOrEqual(ancho - 16)
      // El dibujo no va solo: el estado se dice con palabras para quien no lo ve, y de qué ciudad es.
      const estado = es.calendario.tiempo.estados[estadoDelTiempo(DE_HOY.codigo)!.estado]
      await expect(tiempo).toHaveAttribute('aria-label', new RegExp(`^${estado}`))
      await expect(page.locator('[data-ver-tiempo-de-hoy]')).toHaveAttribute('aria-label', /^El tiempo de Madrid, la ciudad de la casa: /)
      expect(await sinDesbordar(page)).toBe(true)
    })
  }

  test('el saludo va en tinta, y la ciudad del tiempo va con el tiempo y no en el saludo', async ({ page }) => {
    await sembrarDemo(page, conCiudad())
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    const saludo = page.locator('main p').filter({ hasText: /^Buenas/ }).first()
    await expect(saludo).toBeVisible()
    // No es el gris apagado de antes (110, 104, 97) ni el verde, que se queda para lo que se pulsa: va en tinta.
    await expect(saludo).not.toHaveCSS('color', 'rgb(110, 104, 97)')
    await expect(saludo).toHaveCSS('color', 'rgb(37, 37, 37)')
    // La ciudad, delante de las temperaturas a cualquier ancho (27-12-2026): en el móvil no se decía en ningún sitio.
    const ciudad = page.locator('main [data-tiempo] [data-ciudad-del-tiempo]').first()
    for (const ancho of [390, 700]) {
      await page.setViewportSize({ width: ancho, height: 900 })
      await expect(ciudad).toBeVisible()
      await expect(ciudad).toHaveText('Madrid')
      await expect(saludo).not.toContainText('Madrid')
      expect(await sinDesbordar(page)).toBe(true)
    }
  })

  test('«Siguiente · en 4 h 30 min» va en la fila del propio plan, y la cabecera ya no lo repite', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')

    // En el móvil la cuenta atrás está bajo el título del plan resaltado y no en una línea suelta de la
    // cabecera, que con el título entero no cabía junto al `+` y sin él gastaba una fila para decir lo mismo.
    const linea = lineaSiguiente(page)
    await expect(linea).toHaveCount(1)
    await expect(linea).toHaveText('Siguiente · en 4 h 30 min')
    await expect(filaDelPlan(page, 'Reunión de vecinos').locator('[data-siguiente]')).toBeVisible()
    // La línea de escritorio sigue en el DOM pero no se ve: no ocupa una fila en blanco.
    await expect(page.locator('main p[data-siguiente]')).toBeHidden()
    expect(await sinDesbordar(page)).toBe(true)
  })

  test('cada plan es una sola línea: la hora, el título y, a la derecha, quién lo tiene', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')

    // El pediatra de Cris (con chip) mide una fila táctil y no 77 px: el chip ya no baja debajo del título.
    const fila = filaDelPlan(page, 'Pediatra de Cris')
    const chip = fila.getByText('Cris', { exact: true })
    const [f, c, titulo] = await Promise.all([
      fila.boundingBox(), chip.boundingBox(), fila.getByText('Pediatra de Cris', { exact: true }).boundingBox(),
    ])
    expect(f!.height, 'una fila, no tres líneas').toBeLessThanOrEqual(52)
    expect(f!.height).toBeGreaterThanOrEqual(44)
    expect(c!.x, 'el chip, a la derecha del título').toBeGreaterThan(titulo!.x + titulo!.width)
    expect(Math.abs((c!.y + c!.height / 2) - (titulo!.y + titulo!.height / 2)), 'en su misma línea').toBeLessThan(4)
  })

  test('las filas de la compra y de las tareas miden lo que su botón de marcar (44 px)', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    await expect(page.getByRole('heading', { name: 'Lo demás por hacer' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Listas de casa' })).toBeVisible()
    const alturas = await page.evaluate(() => {
      const filas = (titulo: string) => {
        const seccion = [...document.querySelectorAll('section')].find(s => s.querySelector('h2')?.textContent?.includes(titulo))!
        return [...seccion.querySelectorAll('li')].filter(li => li.querySelector('button')).map(li => li.getBoundingClientRect().height)
      }
      return { compra: filas('Listas de casa'), tareas: filas('Lo demás por hacer') }
    })
    expect(alturas.compra.length, 'tres cosas a la vista').toBe(3)
    expect(alturas.tareas.length).toBeGreaterThan(0)
    for (const h of [...alturas.compra, ...alturas.tareas]) {
      expect(h).toBeGreaterThanOrEqual(44)
      expect(h, 'sin relleno de más').toBeLessThanOrEqual(46)
    }
  })

  test('sin ciudad no hay tiempo, y sin planes por delante no hay «Siguiente»', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('21:00'))
    await page.goto('/home')
    await expect(page.getByText('Buenas noches')).toBeVisible()
    await expect(page.locator('[data-tiempo]')).toHaveCount(0)
    await expect(lineaSiguiente(page)).toHaveCount(0)
    // El `+` sigue ahí: apuntar algo no depende de nada de lo anterior.
    await expect(page.getByRole('button', { name: 'Apuntar para hoy', exact: true })).toBeVisible()
    // Y sin tiempo la cabecera es el saludo y el `+`: una línea, sin hueco debajo.
    const cabecera = await page.evaluate(() => {
      const saludo = [...document.querySelectorAll('main p')].find(p => /^Buenas/.test(p.textContent ?? ''))!
      return saludo.closest('div.px-4')!.getBoundingClientRect().height
    })
    expect(cabecera, 'una sola línea de saludo').toBeLessThanOrEqual(56)
  })

  test('un día sin agenda en el móvil es una sola fila, sin rótulo visible ni enlace de apuntar', async ({ page }) => {
    await sembrarDemo(page, {
      events: db.events.filter(e => !e.start_at.startsWith(HOY)),
      tasks: db.tasks.filter(t => t.due_date !== HOY),
    })
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    await expect(page.getByText('Un día sin agenda', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Apuntar un plan', exact: true })).toBeHidden()
    const alto = await page.getByText('Un día sin agenda', { exact: true }).evaluate(p => p.parentElement!.getBoundingClientRect().height)
    expect(alto, 'una fila compacta').toBeLessThanOrEqual(56)
    // El corazón va con los tokens `calma` de `globals.css` (27-12-2026), no con hex sueltos. Un nombre mal escrito no
    // genera clase y lo dejaría sin fondo, así que se mira el color que resulta: el crema y el marrón de siempre.
    const corazon = await page.getByText('Un día sin agenda', { exact: true }).evaluate(p => {
      const estilo = getComputedStyle(p.parentElement!.firstElementChild!)
      return [estilo.backgroundColor, estilo.color]
    })
    expect(corazon).toEqual(['rgb(241, 230, 216)', 'rgb(154, 107, 85)'])
  })

  test('un plan en curso no tiene cuenta atrás: dice «Ahora» y cuál es', async ({ page }) => {
    // Con hora de fin: sin ella, un plan cuenta como pasado en cuanto empieza.
    const enCurso = event({ id: 'en-curso', title: 'Taller de cerámica', start_at: `${HOY}T18:00:00`, end_at: `${HOY}T19:30:00` })
    await sembrarDemo(page, { events: [...db.events, enCurso] })
    await page.clock.setFixedTime(A_LAS('18:45'))
    await page.goto('/home')
    // El título y la hora son los de su fila, que está resaltada; la línea dice «Ahora», sin cuenta atrás.
    const linea = lineaSiguiente(page)
    await expect(linea).toHaveText('Ahora')
    const fila = filaDelPlan(page, 'Taller de cerámica')
    await expect(fila.locator('[data-siguiente]')).toBeVisible()
    await expect(fila).toContainText('18:00')
    await expect(linea).not.toContainText(' en ')
  })

  // Lo que viene es una semana (24-12-2026): siete celdas desde hoy y el detalle del día elegido debajo. Sustituye a las
  // tres cajas de «Mañana», «Próximos días» y «Próxima semana», y a la regla de que «Mañana» subiera de noche: ahora la
  // semana va siempre justo debajo de lo de hoy. **Arranca en hoy** (28-12-2026; fue mañana), y el detalle de hoy no
  // repite lo que ya dice la tarjeta de arriba: ni planes, ni tareas, ni cumpleaños. Sí quien falta, que la tarjeta no dice.
  test.describe('la semana de Inicio', () => {
    const manana = event({ id: 'manana-demo', title: 'Dentista de Javi', start_at: '2026-06-18T09:00:00' })
    const fuera = event({ id: 'fuera-hoy', kind: 'vacaciones', title: 'Vacaciones', all_day: true, member_id: 'm1', start_at: '2026-06-16T00:00:00', end_at: '2026-06-19T23:59:00' })
    const semana = (page: Page) => page.locator('section').filter({ has: page.getByRole('heading', { name: 'Esta semana' }) })

    for (const hora of ['14:00', '19:30', '21:00']) {
      test(`a las ${hora} arranca en hoy sin repetir la tarjeta, justo debajo de ella; mañana, a un toque`, async ({ page }) => {
        await sembrarDemo(page, { events: [...db.events, manana, fuera] })
        await page.clock.setFixedTime(A_LAS(hora))
        await page.goto('/home')
        await expect(page.getByRole('heading', { name: 'Esta semana' })).toHaveCount(1)
        const celdas = semana(page).locator('button[aria-pressed]:not([data-casilla-tarea])')
        await expect(celdas.first()).toHaveAttribute('aria-pressed', 'true')
        const deHoy = semana(page).getByRole('region', { name: 'Qué hay el 17 de junio' })
        await expect(deHoy.locator('[data-dia-del-panel]')).toContainText('Hoy')
        // Lo de la tarjeta no se repite: ni los planes, ni las tareas, ni un «Nada apuntado» que sería falso.
        await expect(deHoy).not.toContainText('Pediatra de Cris')
        await expect(deHoy).not.toContainText('Dar la vitamina a Cris')
        await expect(deHoy).not.toContainText(es.calendario.panelDelDia.nadaApuntado)
        // Quien falta sí, que la tarjeta no lo dice.
        await expect(deHoy.locator('[data-ausencias-del-dia]')).toContainText('Vacaciones')
        await celdas.nth(1).click()
        const detalle = semana(page).getByRole('region', { name: 'Qué hay el 18 de junio' })
        await expect(detalle).toContainText('Dentista de Javi')
        // Las cajas de antes ya no existen.
        for (const titulo of ['Mañana', 'Próximos días', 'Próxima semana']) {
          await expect(page.getByRole('heading', { name: titulo, exact: true })).toHaveCount(0)
        }
        // Va antes que la compra y las tareas, que siguen debajo.
        const alto = (nombre: string | RegExp) => page.getByRole('heading', { name: nombre }).evaluate(h => h.getBoundingClientRect().top)
        expect(await alto('Esta semana')).toBeLessThan(await alto(/Listas de casa/))
      })
    }

    test('son siete días desde hoy y tocar uno cambia el detalle', async ({ page }) => {
      await sembrarDemo(page, { events: [...db.events, manana] })
      await page.clock.setFixedTime(A_LAS('14:00'))
      await page.goto('/home')
      // Los días, no las casillas de las tareas del detalle, que también dicen si están pulsadas.
      const celdas = semana(page).locator('button[aria-pressed]:not([data-casilla-tarea])')
      await expect(celdas).toHaveCount(7)
      await expect(celdas.first()).toHaveAttribute('aria-label', /miércoles, 17 de junio/)
      await expect(celdas.last()).toHaveAttribute('aria-label', /martes, 23 de junio/)
      await expect(celdas.first()).toHaveAttribute('aria-pressed', 'true')

      await celdas.nth(2).click()
      await expect(celdas.nth(2)).toHaveAttribute('aria-pressed', 'true')
      const detalle = semana(page).getByRole('region', { name: 'Qué hay el 19 de junio' })
      await expect(detalle).toContainText('Abuelos vienen a merendar')
      await expect(detalle).not.toContainText('Dentista de Javi')
    })

    test('un plan de la semana se abre desde su detalle', async ({ page }) => {
      await sembrarDemo(page, { events: [...db.events, manana] })
      await page.clock.setFixedTime(A_LAS('14:00'))
      await page.goto('/home')
      await semana(page).locator('button[aria-pressed]:not([data-casilla-tarea])').nth(1).click()
      await semana(page).getByRole('region', { name: 'Qué hay el 18 de junio' }).getByText('Dentista de Javi').click()
      await expect(page.getByRole('dialog', { name: 'Editar lo apuntado' })).toBeVisible()
    })
  })

  // «Lo demás por hacer» enseñaba «06/18»: mes y día al revés, en una app en español. Ahora es «20 jun», como en Tareas.
  test('la fecha de lo demás por hacer es «20 jun» y no «06/20»', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    const seccion = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lo demás por hacer' }) })
    const fila = seccion.locator('li').filter({ hasText: 'Sacar la basura' })
    await expect(fila).toContainText('20 jun')
    await expect(fila).not.toContainText('06/20')
  })

  // **Lo que ya está arriba, en el día elegido de la semana, no se repite debajo** (27-12-2026): el jueves 18 de la demo
  // tiene «Llamar al seguro del coche» y «Poner una lavadora», y salían dos veces seguidas. Debajo queda una línea que lo
  // dice, y al elegir otro día vuelven a su sitio.
  test('las tareas del día elegido en la semana no se repiten en lo demás por hacer', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    const semana = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Esta semana' }) })
    const resto = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lo demás por hacer' }) })

    // De partida está elegido hoy, cuyas tareas van en la tarjeta: abajo no falta nada y no hay línea.
    await expect(resto.locator('li').filter({ hasText: 'Llamar al seguro del coche' })).toContainText('18 jun')
    await expect(resto.locator('[data-en-la-semana]')).toHaveCount(0)

    // Con el jueves 18 elegido, sus dos tareas van arriba y no debajo.
    await semana.locator('button[aria-pressed]').nth(1).click()
    await expect(semana.getByRole('region', { name: 'Qué hay el 18 de junio' })).toContainText('Llamar al seguro del coche')
    await expect(resto.locator('li').filter({ hasText: 'Llamar al seguro del coche' })).toHaveCount(0)
    await expect(resto.locator('li').filter({ hasText: 'Poner una lavadora' })).toHaveCount(0)
    await expect(resto.locator('[data-en-la-semana]')).toHaveText('2 del jueves 18 están arriba, en la semana')

    // Con el sábado 20 elegido, el seguro vuelve abajo con su fecha y la basura sube.
    await semana.locator('button[aria-pressed]').nth(3).click()
    await expect(resto.locator('li').filter({ hasText: 'Llamar al seguro del coche' })).toContainText('18 jun')
    await expect(resto.locator('li').filter({ hasText: 'Sacar la basura' })).toHaveCount(0)
    await expect(resto.locator('[data-en-la-semana]')).toHaveText('Una del sábado 20 está arriba, en la semana')

    // Un día sin tareas no deja línea.
    await semana.locator('button[aria-pressed]').nth(2).click()
    await expect(resto.locator('[data-en-la-semana]')).toHaveCount(0)
    expect(await sinDesbordar(page)).toBe(true)
  })

  test('la compra se ve sin desplegar, con «Ver todo lo que falta» debajo, y lo que se marca se va', async ({ page }) => {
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

    // El pliegue se fue (27-12-2026): ahora es un enlace a la vista «Lo que falta» de Listas.
    await expect(seccion.locator('[aria-expanded]')).toHaveCount(0)
    const verTodo = seccion.getByRole('link', { name: 'Ver todo lo que falta' })
    await expect(verTodo).toHaveAttribute('href', '/lists?vista=falta')

    // Sin «Ir a Listas» (28-12-2026): aquí se ve lo que falta y se apunta; Listas está en la barra de abajo.
    await expect(seccion.getByRole('link')).toHaveCount(1)
    await expect(seccion.getByRole('link', { name: 'Ir a Listas' })).toHaveCount(0)

    // Marcar sin abrir nada: la fila se va y el enlace sigue ahí.
    await seccion.getByRole('button', { name: 'Ya tenéis "Detergente", quitar de lo que falta' }).click()
    await expect(seccion.getByText('Detergente')).toHaveCount(0)
    await expect(verTodo).toBeVisible()
    expect(await sinDesbordar(page)).toBe(true)
  })

  test('con todo a la vista, «Ver todo lo que falta» sigue ahí', async ({ page }) => {
    const pendientes = db.listItems.filter(i => i.list_id === 'l1' && !i.completed).slice(0, 2)
    await sembrarDemo(page, { listItems: pendientes })
    await page.goto('/home')
    const seccion = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Listas de casa' }) })
    await expect(seccion.getByText(pendientes[0].text)).toBeVisible()
    await expect(seccion.getByRole('link', { name: 'Ver todo lo que falta' })).toBeVisible()
  })

  test.describe('el `+` de la tarjeta', () => {
    const abrirMenu = async (page: Page) => {
      await page.getByRole('button', { name: 'Apuntar para hoy', exact: true }).click()
      const menu = page.getByRole('dialog', { name: '¿Qué quieres apuntar?' })
      await expect(menu).toBeVisible()
      return menu
    }

    // Sin la compra (28-12-2026): apuntaba en la lista que la app elegía sola, y la compra ya tiene su `+` en la cesta.
    test('ofrece un plan y una tarea, y no la compra', async ({ page }) => {
      await page.goto('/home')
      const menu = await abrirMenu(page)
      // Las filas del menú: los botones con texto (el otro del sheet es «Cerrar», solo con su icono).
      await expect(menu.getByRole('button').filter({ hasText: /\S/ })).toHaveText(['Un plan', 'Una tarea'])
      await expect(menu.getByRole('button', { name: /^Algo en/ })).toHaveCount(0)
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

    test('algo para la compra, desde el `+` de la cesta, va a la cesta de la vista, lo dice, y sale en «Lo que falta»', async ({ page }) => {
      await page.goto('/home')
      const seccion = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Listas de casa' }) })

      await seccion.getByRole('button', { name: 'Apuntar algo en Compra' }).click()
      await expect(page.getByRole('dialog', { name: 'Añadir a Compra' })).toBeVisible()
      // Por qué a esa lista, a la vista y no solo para un lector de pantalla.
      await expect(page.locator('[data-aviso-destino]')).toHaveText('Va a Compra, la lista con más cosas pendientes. Para elegir otra, «Ver todo lo que falta».')
      await page.locator('#item-text').fill('Pilas AAA')
      await page.locator('button[type="submit"][form="item-form"]').click()

      // Cae fuera de las tres de la vista: se ve en «Lo que falta», dentro de Compra.
      await expect(seccion.getByText('Pilas AAA')).toHaveCount(0)
      await seccion.getByRole('link', { name: 'Ver todo lo que falta' }).click()
      await expect(page.locator('[data-grupo-lista="l1"]').getByText('Pilas AAA')).toBeVisible()
      const cosas = await cuantoQuedaGuardado(page, 'listItems') as { text: string; list_id: string }[]
      expect(cosas.find(c => c.text === 'Pilas AAA')?.list_id).toBe('l1')
    })
  })

  // Las tareas justo bajo la semana (que dice que algo vence, no qué) y los cumpleaños pegados a la compra (24-12-2026).
  test('en el móvil: la semana, las tareas, la compra y los cumpleaños, en ese orden', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    // «Esta semana» y «Listas de casa» llevan su botón dentro del rótulo, así que se busca por el principio del nombre.
    const alto = (nombre: string) => page.getByRole('heading', { name: new RegExp(`^${nombre}`) }).evaluate(h => h.getBoundingClientRect().top)
    const [semana, tareas, compra, cumples] = await Promise.all(['Esta semana', 'Lo demás por hacer', 'Listas de casa', 'Cumpleaños'].map(alto))
    expect(semana).toBeLessThan(tareas)
    expect(tareas).toBeLessThan(compra)
    expect(compra, 'los cumpleaños, a continuación de la compra').toBeLessThan(cumples)
    expect(await sinDesbordar(page)).toBe(true)
  })

  test('un día con solo un cumpleaños no deja una caja vacía en la tarjeta', async ({ page }) => {
    const cumple = event({ id: 'cumple-hoy', title: 'Nico del cole', kind: 'cumple', all_day: true, start_at: `${HOY}T00:00:00` })
    await sembrarDemo(page, { events: [cumple], tasks: [], mealPlans: [] })
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    await expect(page.getByText('Hoy es el cumple de Nico del cole')).toBeVisible()
    // La superficie que reúne planes, tareas y comidas se apaga sola cuando no tiene nada.
    await expect(page.locator('div.divide-y.empty\\:hidden')).toBeHidden()
  })
})

test.describe('en escritorio', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  // Un día sin planes ni tareas (24-12-2026): la columna de planes mide lo que la de Comidas y el mensaje, pequeño y a media
  // altura, la dejaba casi vacía. Ahora lleva su rótulo, el mensaje va centrado y ofrece apuntar un plan.
  test('un día sin agenda: la columna lleva su rótulo, el mensaje centrado y «Apuntar un plan»', async ({ page }) => {
    await sembrarDemo(page, {
      events: db.events.filter(e => !e.start_at.startsWith(HOY)),
      tasks: db.tasks.filter(t => t.due_date !== HOY),
    })
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    const mensaje = page.getByText('Un día sin agenda', { exact: true })
    await expect(mensaje).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Planes de hoy', exact: true })).toBeVisible()
    const m = await mensaje.evaluate(p => {
      const columna = p.parentElement!.parentElement!.getBoundingClientRect()
      const r = p.getBoundingClientRect()
      return { centro: (r.left + r.right) / 2, columna: (columna.left + columna.right) / 2 }
    })
    expect(Math.abs(m.centro - m.columna), 'centrado en su columna').toBeLessThan(4)
    await page.getByRole('button', { name: 'Apuntar un plan', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Apuntar en el calendario' })).toBeVisible()
  })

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

  // **La cabecera dice cuánto falta y la fila del plan dice qué y a qué hora** (27-12-2026): con el título y la hora en
  // las dos, «Reunión de vecinos · 18:30» salía dos veces a un palmo.
  test('el `+` y la cabecera dicen el tiempo y cuánto falta, sin repetir el plan de la primera columna', async ({ page }) => {
    await sembrarDemo(page, conCiudad())
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    await expect(page.locator(`main [data-tiempo="${HOY}"]`).first()).toBeVisible()
    const linea = lineaSiguiente(page)
    await expect(linea).toHaveText('Siguiente · en 4 h 30 min')
    await expect(linea).not.toContainText('Reunión de vecinos')
    await expect(linea).not.toContainText('18:30')
    // El plan se lee entero en su fila, en la columna de los planes de hoy.
    await expect(page.locator('main').getByRole('button', { name: /Reunión de vecinos/ }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Apuntar para hoy', exact: true })).toBeVisible()
  })

  // El orden de siempre, que el del móvil no toca: la compra a la izquierda, las tareas a su lado y los cumpleaños debajo de la compra.
  test('la compra, las tareas al lado y los cumpleaños bajo la compra', async ({ page }) => {
    await page.clock.setFixedTime(A_LAS('14:00'))
    await page.goto('/home')
    const pos = (nombre: string) => page.getByRole('heading', { name: new RegExp(`^${nombre}`) }).evaluate(h => { const r = h.getBoundingClientRect(); return { x: r.x, y: r.y } })
    const [compra, tareas, cumples] = await Promise.all(['Listas de casa', 'Lo demás por hacer', 'Cumpleaños'].map(pos))
    expect(compra.x).toBeLessThan(tareas.x)
    expect(Math.abs(compra.y - tareas.y), 'a la misma altura').toBeLessThan(4)
    expect(Math.abs(cumples.x - compra.x), 'en la columna de la compra').toBeLessThan(2)
    expect(cumples.y).toBeGreaterThan(compra.y)
  })

  test('el menú de apuntar se abre como modal centrado en escritorio', async ({ page }) => {
    await page.goto('/home')
    await page.getByRole('button', { name: 'Apuntar para hoy', exact: true }).click()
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
