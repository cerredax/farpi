import { test, expect, type Locator, type Page } from '@playwright/test'
import { db } from '../src/lib/store/db'
import { sembrarDemo } from './demo'
import { elegirVista } from './vistas'
import { event } from './unit/fixtures'
import type { Event } from '../src/types'

// Quién falta y cuánto hay cada día, en las cuatro vistas del calendario (27-12-2026).
//
// El caso de referencia: Carlos de vacaciones del 15 al 21 de junio y María descansa el 17 y el 18. El 17, el
// día de la demo, tiene además dos citas (el pediatra de Cris y la reunión de vecinos), dos tareas y lluvia por
// la tarde. Su celda del mes tiene que enseñar las dos franjas, una continua y otra discontinua, «● 2», «□ 2» y
// el tiempo, sin que nada se pise; y su detalle, las dos ausencias enteras y editables.

const HOY = new Date('2026-06-17T09:40:00')

const ausencia = (id: string, kind: 'vacaciones' | 'descanso', quien: { member_id?: string; child_id?: string }, desde: string, hasta: string) =>
  event({ id, kind, title: kind === 'vacaciones' ? 'Vacaciones' : 'Descanso', all_day: true, member_id: quien.member_id ?? null, child_id: quien.child_id ?? null, start_at: `${desde}T00:00:00`, end_at: `${hasta}T23:59:00` })

const CARLOS = ausencia('a-carlos', 'vacaciones', { member_id: 'm1' }, '2026-06-15', '2026-06-21')
const MARIA = ausencia('a-maria', 'descanso', { member_id: 'm2' }, '2026-06-17', '2026-06-18')

async function preparar(page: Page, extra: Event[] = []) {
  await sembrarDemo(page, {
    families: [{ ...db.families[0], weather_city: 'Madrid', weather_lat: 40.42, weather_lon: -3.7 }],
    events: [...db.events, CARLOS, MARIA, ...extra],
  })
  await page.clock.setFixedTime(HOY)
}

/** El botón de un día de la rejilla, por el principio de su nombre accesible («miércoles, 17 de junio»). */
const celda = (page: Page, dia: string) => page.locator('main').getByRole('button', { name: new RegExp(`^${dia}`) })

/** Las piezas de una celda, de arriba abajo, y si alguna se pisa con la siguiente o se sale de la celda. */
const piezasDeLaCelda = (c: Locator) => c.evaluate(el => {
  const caja = el.getBoundingClientRect()
  const piezas = [
    el.querySelector('span'),
    el.querySelector('.carriles-ausencia'),
    el.querySelector('[data-recuentos]'),
    el.querySelector('[data-tiempo]'),
  ].filter((p): p is HTMLElement => !!p).map(p => p.getBoundingClientRect())
  const fuera = piezas.some(r => r.left < caja.left - 0.5 || r.right > caja.right + 0.5 || r.top < caja.top - 0.5 || r.bottom > caja.bottom + 0.5)
  const pisadas = piezas.slice(1).some((r, i) => r.top < piezas[i].bottom - 0.5)
  return { cuantas: piezas.length, fuera, pisadas, ancho: caja.width, alto: caja.height }
})

for (const ancho of [320, 390, 430]) {
  test.describe(`el mes a ${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: 800 }, isMobile: true, hasTouch: true })

    test('el 17: dos franjas distinguibles, «● 2», «□ 2» y el tiempo, sin pisarse', async ({ page }) => {
      await preparar(page)
      await page.goto('/calendar')
      await elegirVista(page, 'Mes')
      const dia = celda(page, 'miércoles, 17 de junio')
      await expect(dia.locator('[data-franja]')).toHaveCount(2)
      // Continua la de las vacaciones, discontinua la del descanso.
      await expect(dia.locator('[data-franja-de="a-carlos"]')).not.toHaveClass(/franja-descanso/)
      await expect(dia.locator('[data-franja-de="a-maria"]')).toHaveClass(/franja-descanso/)
      await expect(dia.locator('[data-recuento="planes"]')).toHaveText('2')
      await expect(dia.locator('[data-recuento="tareas"]')).toHaveText('2')
      await expect(dia.locator('[data-tiempo]')).toBeVisible()

      const piezas = await piezasDeLaCelda(dia)
      expect(piezas).toMatchObject({ cuantas: 4, fuera: false, pisadas: false })
      expect(piezas.ancho, 'la celda se toca con un dedo').toBeGreaterThanOrEqual(44)
      expect(piezas.alto).toBeGreaterThanOrEqual(44)

      // Lo mismo en palabras, con la fecha delante.
      await expect(dia).toHaveAttribute('aria-label', /^miércoles, 17 de junio, 2 planes, 2 tareas, Carlos de vacaciones, María descansa/)
      // Nada desborda a lo ancho.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho)
    })

    test('cada ausencia va a la misma altura todo su tramo, y la semana queda alineada', async ({ page }) => {
      await preparar(page)
      await page.goto('/calendar')
      await elegirVista(page, 'Mes')
      const semana = ['lunes, 15', 'martes, 16', 'miércoles, 17', 'jueves, 18', 'viernes, 19', 'sábado, 20', 'domingo, 21']
      const alturas = async (selector: string, dias: string[]) => Promise.all(dias.map(d =>
        celda(page, `${d} de junio`).locator(selector).first().evaluate(el => Math.round(el.getBoundingClientRect().top))))
      // La de Carlos, en el mismo carril de lunes a domingo; la de María, debajo.
      const carlos = await alturas('[data-franja-de="a-carlos"]', semana)
      expect(new Set(carlos).size).toBe(1)
      const maria = await alturas('[data-franja-de="a-maria"]', ['miércoles, 17', 'jueves, 18'])
      expect(new Set(maria).size).toBe(1)
      expect(maria[0]).toBeGreaterThan(carlos[0])
      // Los números y los recuentos, a la misma altura en los siete días, tengan o no algo.
      expect(new Set(await alturas('span', semana)).size).toBe(1)
      expect(new Set(await alturas('[data-recuentos]', semana)).size).toBe(1)
      // Los extremos se redondean donde empieza y acaba.
      await expect(celda(page, 'lunes, 15 de junio').locator('[data-franja-de="a-carlos"]')).toHaveClass(/rounded-l-full/)
      await expect(celda(page, 'miércoles, 17 de junio').locator('[data-franja-de="a-carlos"]')).not.toHaveClass(/rounded/)
      await expect(celda(page, 'domingo, 21 de junio').locator('[data-franja-de="a-carlos"]')).toHaveClass(/rounded-r-full/)
    })

    test('tocar el 18 enseña sus dos ausencias enteras, y cada fila abre la suya', async ({ page }) => {
      await preparar(page)
      await page.goto('/calendar')
      await elegirVista(page, 'Mes')
      await celda(page, 'jueves, 18 de junio').click()
      await expect(page.locator('[data-dia-del-panel]')).toContainText('18 de junio')
      const filas = page.locator('[data-ausencias-del-dia] [data-fila-ausencia]')
      await expect(filas).toHaveCount(2)
      await expect(filas.nth(0)).toHaveAccessibleName('Editar: Carlos · Vacaciones del 15 al 21 de junio')
      await expect(filas.nth(1)).toHaveAccessibleName('Editar: María · Descansa del 17 al 18 de junio')
      await expect(filas.nth(0)).toContainText('Carlos')
      await expect(filas.nth(0)).toContainText('Vacaciones del 15 al 21 de junio')
      for (const fila of await filas.all()) {
        const caja = (await fila.boundingBox())!
        expect(caja.height).toBeGreaterThanOrEqual(44)
      }
      // Antes que los planes y las tareas del día.
      const tarea = page.locator('section[aria-label^="Qué hay"]').getByText('Llamar al seguro del coche')
      expect((await filas.nth(1).boundingBox())!.y).toBeLessThan((await tarea.boundingBox())!.y)
      await filas.nth(1).click()
      const sheet = page.getByRole('dialog', { name: 'Editar lo apuntado' })
      await expect(sheet).toBeVisible()
      // La de María: su primer día es el 17.
      await expect(sheet.getByLabel('Desde')).toHaveValue('2026-06-17')
      await expect(sheet.getByLabel('Hasta')).toHaveValue('2026-06-18')
    })
  })
}

test.describe('el mes en el móvil', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('tocar un día de la última semana asoma su detalle sin sacar el mes de la pantalla', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await elegirVista(page, 'Mes')
    const dia = celda(page, 'martes, 30 de junio')
    await dia.click()
    const rotulo = page.locator('[data-dia-del-panel]')
    await expect(rotulo).toContainText('30 de junio')
    // El encabezado del detalle, entre la cabecera fija (56 px) y la barra de abajo.
    await expect.poll(async () => {
      const r = (await rotulo.boundingBox())!
      const barra = (await page.locator('[data-barra-inferior]').boundingBox())!
      return r.y >= 56 && r.y + r.height <= barra.y
    }).toBe(true)
    // Y el día tocado sigue a la vista: se ha desplazado lo justo, no hasta el detalle.
    const caja = (await dia.boundingBox())!
    expect(caja.y + caja.height).toBeGreaterThan(56)
  })

  test('dos citas de una misma persona cuentan dos, y un día vacío no enseña nada', async ({ page }) => {
    await preparar(page, [
      event({ id: 'c1', title: 'Médico', member_id: 'm1', start_at: '2026-06-24T10:00:00' }),
      event({ id: 'c2', title: 'Gestoría', member_id: 'm1', start_at: '2026-06-24T12:00:00' }),
    ])
    await page.goto('/calendar')
    await elegirVista(page, 'Mes')
    await expect(celda(page, 'miércoles, 24 de junio').locator('[data-recuento="planes"]')).toHaveText('2')
    const vacio = celda(page, 'viernes, 26 de junio')
    await expect(vacio.locator('[data-recuento]')).toHaveCount(0)
    await expect(vacio.locator('[data-franja]')).toHaveCount(0)
    await expect(vacio).toHaveAttribute('aria-label', /^viernes, 26 de junio, sin planes/)
  })

  test('una ausencia de un día se cierra por los dos lados, y una que cruza de mes no se corta', async ({ page }) => {
    await preparar(page, [
      ausencia('a-uno', 'descanso', { member_id: 'm1' }, '2026-06-25', '2026-06-25'),
      ausencia('a-cruza', 'vacaciones', { member_id: 'm2' }, '2026-06-29', '2026-07-03'),
    ])
    await page.goto('/calendar')
    await elegirVista(page, 'Mes')
    const uno = celda(page, 'jueves, 25 de junio').locator('[data-franja-de="a-uno"]')
    await expect(uno).toHaveClass(/rounded-l-full/)
    await expect(uno).toHaveClass(/rounded-r-full/)
    // El 30 de junio sigue el 1 de julio: ni ese lado se redondea, ni el 1 empieza de cero.
    await expect(celda(page, 'martes, 30 de junio').locator('[data-franja-de="a-cruza"]')).not.toHaveClass(/rounded-r-full/)
    await expect(celda(page, 'miércoles, 1 de julio').locator('[data-franja-de="a-cruza"]')).not.toHaveClass(/rounded-l-full/)
  })

  test('con tres ausencias a la vez caben dos, la tercera se cuenta y el detalle las dice todas', async ({ page }) => {
    await preparar(page, [ausencia('a-cris', 'descanso', { child_id: '1' }, '2026-06-18', '2026-06-18')])
    await page.goto('/calendar')
    await elegirVista(page, 'Mes')
    const dia = celda(page, 'jueves, 18 de junio')
    await expect(dia.locator('[data-franja]')).toHaveCount(2)
    await expect(dia.locator('[data-ausencias-ocultas]')).toHaveText('+1')
    await expect(dia).toHaveAttribute('aria-label', /Carlos de vacaciones, María descansa, Cris descansa/)
    expect((await piezasDeLaCelda(dia)).pisadas).toBe(false)
    await dia.click()
    await expect(page.locator('[data-ausencias-del-dia] [data-fila-ausencia]')).toHaveCount(3)
  })
})

test.describe('Semana, Día y Agenda en el móvil', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('Semana: una franja por ausencia con un solo rótulo, que dice que empezó antes y se sigue leyendo al deslizar', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await elegirVista(page, 'Semana')
    // La semana arranca en el día elegido, el 17: las vacaciones de Carlos vienen del lunes 15.
    const carlos = page.locator('[data-franja-semana="vacaciones"]')
    await expect(carlos).toHaveCount(1)
    // En el móvil, solo el nombre: el tipo lo dicen el icono y la línea, y la etiqueta accesible lo dice entero.
    await expect(carlos).toHaveText('Carlos')
    await expect(carlos).toHaveAttribute('data-empezo-antes', 'true')
    await expect(carlos).toHaveAccessibleName(/Carlos · Vacaciones del 15 al 21 de junio \(empezó antes\)/)
    const maria = page.locator('[data-franja-semana="descanso"]')
    await expect(maria).toHaveCount(1)
    await expect(maria).toHaveText('María')
    await expect(maria).toHaveAccessibleName(/María · Descansa del 17 al 18 de junio/)
    expect((await carlos.boundingBox())!.height).toBeGreaterThanOrEqual(44)

    // Al deslizar la semana hasta el sábado, el rótulo de Carlos se queda dentro de lo que se ve.
    const eje = page.locator('[data-eje]')
    await eje.evaluate(el => { el.scrollLeft = el.scrollWidth })
    await expect.poll(async () => {
      const rotulo = (await carlos.locator('span.sticky').boundingBox())!
      const caja = (await eje.boundingBox())!
      return rotulo.x >= caja.x + 56 && rotulo.x + rotulo.width <= caja.x + caja.width + 0.5
    }).toBe(true)
  })

  test('Día: las ausencias en «Todo el día», con quién, el tipo y hasta cuándo, y la fila entera abre la suya', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await elegirVista(page, 'Día')
    const franjas = page.locator('[data-franja-semana]')
    await expect(franjas).toHaveCount(2)
    await expect(franjas.nth(0)).toContainText('Carlos · Vacaciones hasta el 21 de junio')
    await expect(franjas.nth(1)).toContainText('María · Descansa hasta el 18 de junio')
    for (const franja of await franjas.all()) expect((await franja.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await franjas.nth(0).click()
    await expect(page.getByRole('dialog', { name: 'Editar lo apuntado' }).getByLabel('Desde')).toHaveValue('2026-06-15')
  })

  test('Agenda: el bloque «Vacaciones y descansos» con cada periodo una vez, por persona y en el buscador', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    await elegirVista(page, 'Agenda')
    const bloque = page.locator('[data-bloque-ausencias]')
    await expect(bloque.getByRole('heading', { name: 'Vacaciones y descansos' })).toBeVisible()
    await expect(bloque.locator('[data-fila-ausencia]')).toHaveCount(2)
    await expect(bloque.getByRole('button', { name: 'Editar: Carlos · Vacaciones del 15 al 21 de junio' })).toBeVisible()
    // Las ausencias no se repiten como un plan de cada día.
    await expect(page.locator('[data-fila-ausencia]:visible')).toHaveCount(2)

    // Por persona: cada una en su grupo, sin repetir el nombre en la fila.
    await page.getByRole('button', { name: 'Por persona' }).click()
    const deCarlos = page.getByRole('region', { name: 'Carlos', exact: true })
    await expect(deCarlos.locator('[data-fila-ausencia]')).toHaveCount(1)
    await expect(deCarlos.locator('[data-fila-ausencia]')).toHaveText('15–21 jun')
    await expect(page.getByRole('region', { name: 'María', exact: true }).locator('[data-fila-ausencia]')).toHaveCount(1)
    await page.getByRole('button', { name: 'Por día' }).click()

    // El buscador las encuentra por el nombre de quien falta, una vez y dichas como ausencia.
    await page.getByPlaceholder('Buscar…').fill('Carlos')
    const resultado = page.locator('[data-resultado="ausencia"]')
    await expect(resultado).toHaveCount(1)
    await expect(resultado).toContainText('Ausencia')
  })

  test('Agenda: los descansos de una persona van en una línea, con su nombre una vez', async ({ page }) => {
    // María descansa además el 22 y el 26: tres periodos suyos y uno de Carlos.
    await preparar(page, [
      ausencia('a-maria-2', 'descanso', { member_id: 'm2' }, '2026-06-22', '2026-06-22'),
      ausencia('a-maria-3', 'descanso', { member_id: 'm2' }, '2026-06-26', '2026-06-26'),
    ])
    await page.goto('/calendar')
    await elegirVista(page, 'Agenda')
    const bloque = page.locator('[data-bloque-ausencias]')
    await expect(bloque.locator('li')).toHaveCount(2)
    await expect(bloque.locator('.etiqueta-persona')).toHaveText(['Carlos', 'María'])
    const deMaria = bloque.locator('li').nth(1).locator('[data-fila-ausencia]')
    // Solo las fechas: el tipo lo dice el icono, y la frase entera, el nombre accesible.
    await expect(deMaria).toHaveText(['17–18 jun', '22 jun', '26 jun'])
    await expect(deMaria.nth(1)).toHaveAccessibleName('Editar: María · Descansa el 22 de junio')
    // Cada pastilla abre la suya y se toca con un dedo.
    for (const pastilla of await deMaria.all()) expect((await pastilla.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    // Las tres en el mismo renglón: son pastillas que envuelven, no una fila por descanso.
    const ys = await Promise.all((await deMaria.all()).map(async p => (await p.boundingBox())!.y))
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await deMaria.nth(1).click()
    await expect(page.getByRole('dialog', { name: 'Editar lo apuntado' }).getByLabel('Desde')).toHaveValue('2026-06-22')
  })
})

test.describe('el mes en escritorio', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('los títulos siguen y las dos franjas se distinguen igual', async ({ page }) => {
    await preparar(page)
    await page.goto('/calendar')
    const dia = celda(page, 'miércoles, 17 de junio')
    await expect(dia.locator('[data-franja-de="a-carlos"]')).not.toHaveClass(/franja-descanso/)
    await expect(dia.locator('[data-franja-de="a-maria"]')).toHaveClass(/franja-descanso/)
    // En escritorio caben los títulos, y los recuentos no salen.
    await expect(page.getByRole('button', { name: 'Pediatra de Cris, a las 10:30' })).toBeVisible()
    await expect(dia.locator('[data-recuentos]')).toBeHidden()
  })
})
