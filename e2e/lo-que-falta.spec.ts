import { test, expect, type Page } from '@playwright/test'
import { db } from '../src/lib/store/db'
import { es } from '../src/lib/i18n/es'
import { CLAVE_DEMO, sembrarDemo } from './demo'

/**
 * La vista «Lo que falta» de Listas (27-12-2026): todo lo pendiente de todas las listas, agrupado por lista, para
 * consultarlo y marcarlo sin abrir cada una. Con la demo fijada el miércoles 17-06-2026 a las 09:40.
 */

const t = es.listas.vista
const A_LAS_0940 = new Date('2026-06-17T09:40:00')

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(A_LAS_0940)
})

const grupos = (page: Page) => page.locator('[data-grupo-lista]')
const grupo = (page: Page, id: string) => page.locator(`[data-grupo-lista="${id}"]`)
const fila = (page: Page, texto: string) => page.locator('[data-grupo-lista] li').filter({ hasText: texto })
const selector = (page: Page) => page.getByRole('group', { name: t.comoVer })

async function guardado(page: Page): Promise<{ id: string; text: string; list_id: string; completed: boolean; quantity: number }[]> {
  return page.evaluate(clave => JSON.parse(localStorage.getItem(clave) ?? '{}').listItems ?? [], CLAVE_DEMO)
}

test('en la demo: 13 cosas en 6 listas, con sus unidades, y nada de «Lo de siempre»', async ({ page }) => {
  await page.goto('/lists?vista=falta')
  await expect(selector(page).getByRole('button', { name: t.loQueFalta })).toHaveAttribute('aria-pressed', 'true')
  await expect(grupos(page)).toHaveCount(6)
  await expect(page.locator('[data-grupo-lista] li')).toHaveCount(13)
  // Cada grupo con su dibujo y su nombre, y lo que abre su lista dice cuántas faltan.
  await expect(grupo(page, 'l1').getByRole('button', { name: t.abrirLista('Compra', 3) })).toContainText('🛒')
  // Las unidades, también la primera.
  await expect(fila(page, 'Fruta y verdura').locator('[data-unidades]')).toHaveText('2')
  await expect(fila(page, 'Café y leche').locator('[data-unidades]')).toHaveText('1')
  // Lo de siempre se queda en su lista.
  for (const hecho of ['Pan de molde', 'Gasas estériles', 'Pilas AA', 'Velas de tarta']) {
    await expect(page.locator('[data-lo-que-falta]')).not.toContainText(hecho)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('marcar quita la cosa y su grupo vacío, «Deshacer» la devuelve, e Inicio dice lo mismo', async ({ page }) => {
  await page.goto('/lists?vista=falta')
  await fila(page, 'Silicona para el baño').getByRole('button', { name: es.listas.fila.yaTeneis('Silicona para el baño') }).click()
  await expect(fila(page, 'Silicona para el baño')).toHaveCount(0)
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(fila(page, 'Silicona para el baño')).toHaveCount(1)

  // Las dos de Bricolaje: el grupo se va con la última.
  for (const texto of ['Silicona para el baño', 'Tacos y tornillos']) {
    await fila(page, texto).getByRole('button', { name: es.listas.fila.yaTeneis(texto) }).click()
    await expect(fila(page, texto)).toHaveCount(0)
  }
  await expect(grupo(page, 'l6')).toHaveCount(0)
  await expect(grupos(page)).toHaveCount(5)

  // Marcar el café aquí lo quita de la cesta de Inicio: es el mismo dato, no una copia.
  await fila(page, 'Café y leche').getByRole('button', { name: es.listas.fila.yaTeneis('Café y leche') }).click()
  await expect(fila(page, 'Café y leche')).toHaveCount(0)
  await page.goto('/home')
  const cesta = page.locator('section').filter({ has: page.getByRole('heading', { name: es.inicio.cesta.titulo }) })
  await expect(cesta.getByText('Fruta y verdura')).toBeVisible()
  await expect(cesta.getByText('Café y leche')).toHaveCount(0)
})

test('las unidades, renombrar y mover desde aquí, y lo ve Inicio', async ({ page }) => {
  await page.goto('/lists?vista=falta')
  // Una unidad más a la fruta.
  await fila(page, 'Fruta y verdura').getByRole('button', { name: es.listas.fila.anadirUnidad('Fruta y verdura') }).click()
  await expect(fila(page, 'Fruta y verdura').locator('[data-unidades]')).toHaveText('3')

  // Tocar el nombre abre el mismo sheet que dentro de una lista: renombrar.
  await fila(page, 'Detergente').getByRole('button', { name: 'Detergente', exact: true }).click()
  const editar = page.getByRole('dialog', { name: es.listas.itemSheet.editarItem })
  await expect(editar).not.toHaveAttribute('inert', '')
  await page.locator('#item-text').fill('Detergente de lavadora')
  await editar.getByRole('button', { name: es.listas.itemSheet.guardar }).click()
  await expect(fila(page, 'Detergente de lavadora')).toHaveCount(1)

  // Y mover: el papel de cocina pasa de Casa a Limpieza.
  await fila(page, 'Papel de cocina').getByRole('button', { name: 'Papel de cocina', exact: true }).click()
  await page.getByRole('button', { name: es.listas.itemSheet.moverAOtraLista }).click()
  await page.getByRole('dialog', { name: es.listas.moverItem.mover('Papel de cocina') }).getByRole('button', { name: /Limpieza/ }).click()
  await expect(grupo(page, 'l5').getByText('Papel de cocina')).toBeVisible()
  await expect(grupo(page, 'l3').getByText('Papel de cocina')).toHaveCount(0)
  const cosas = await guardado(page)
  expect(cosas.find(c => c.text === 'Papel de cocina')?.list_id).toBe('l5')

  // Inicio: la fruta con sus tres unidades y el detergente con su nombre nuevo.
  await page.goto('/home')
  const cesta = page.locator('section').filter({ has: page.getByRole('heading', { name: es.inicio.cesta.titulo }) })
  await expect(cesta.getByText('Fruta y verdura')).toContainText('×3')
  await expect(cesta.getByText('Detergente de lavadora')).toBeVisible()
})

test('el `+` dice lo que hace en cada vista: una lista nueva, o algo que falta eligiendo la lista', async ({ page }) => {
  await page.goto('/lists')
  await expect(selector(page).getByRole('button', { name: t.porLista })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: t.nuevaLista }).click()
  await expect(page.getByRole('dialog', { name: t.nuevaLista })).not.toHaveAttribute('inert', '')
  await page.keyboard.press('Escape')

  await selector(page).getByRole('button', { name: t.loQueFalta }).click()
  await expect(page).toHaveURL(/\/lists\?vista=falta$/)
  await expect(page.getByRole('button', { name: t.nuevaLista })).toHaveCount(0)
  await page.getByRole('button', { name: t.apuntarQueFalta }).click()
  const hoja = page.getByRole('dialog', { name: t.apuntarQueFalta })
  await expect(hoja).not.toHaveAttribute('inert', '')
  // Arranca en la cesta que más tiene pendiente (Compra) y se cambia a otra.
  const destinos = hoja.getByRole('group', { name: es.listas.itemSheet.enQueLista })
  await expect(destinos.getByRole('button', { name: /Compra/ })).toHaveAttribute('aria-pressed', 'true')
  await destinos.getByRole('button', { name: /Farmacia/ }).click()
  await expect(destinos.getByRole('button', { name: /Farmacia/ })).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#item-text').fill('Ibuprofeno')
  await hoja.getByRole('button', { name: es.listas.itemSheet.anadir }).click()
  await expect(grupo(page, 'l2').getByText('Ibuprofeno')).toBeVisible()
  expect((await guardado(page)).find(c => c.text === 'Ibuprofeno')?.list_id).toBe('l2')
})

test('buscar aquí busca solo en lo que falta, y al borrarlo vuelve la vista entera', async ({ page }) => {
  await page.goto('/lists?vista=falta')
  const buscador = page.getByRole('searchbox', { name: t.buscarEnLoQueFaltaAria })
  await buscador.fill('papel')
  // «Papel de cocina» (Casa) y «Papel de regalo» (Regalos): los dos pendientes.
  await expect(page.locator('[data-solo-lo-que-falta]')).toHaveText(t.soloEnLoQueFalta(2))
  await expect(page.locator('[data-grupo-lista] li')).toHaveCount(2)
  // «Pilas AA» está en lo de siempre: aquí no sale.
  await buscador.fill('pilas')
  await expect(page.getByText(t.ningunoFalta('pilas'))).toBeVisible()
  // La vista elegida no cambia al buscar, y al borrar vuelve todo.
  await buscador.fill('')
  await expect(page).toHaveURL(/\/lists\?vista=falta$/)
  await expect(page.locator('[data-grupo-lista] li')).toHaveCount(13)
  // En «Por lista» la búsqueda sigue siendo la de siempre, en todas las listas y también en lo de siempre.
  await selector(page).getByRole('button', { name: t.porLista }).click()
  await page.getByRole('searchbox', { name: t.buscarEnTodasAria }).fill('pilas')
  await expect(page.getByText(t.resultados(1))).toBeVisible()
})

test('desde Inicio, «Ver todo lo que falta» abre esta vista, aguanta una recarga y «atrás» vuelve a Inicio', async ({ page }) => {
  await page.goto('/home')
  await page.getByRole('link', { name: es.inicio.cesta.verLoQueFalta }).click()
  await expect(page).toHaveURL(/\/lists\?vista=falta$/)
  await expect(grupos(page)).toHaveCount(6)
  await page.reload()
  await expect(selector(page).getByRole('button', { name: t.loQueFalta })).toHaveAttribute('aria-pressed', 'true')
  await expect(grupos(page)).toHaveCount(6)
  // Cambiar de vista no deja pasos atrás dentro de Listas.
  await selector(page).getByRole('button', { name: t.porLista }).click()
  await expect(page).toHaveURL(/\/lists$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/home$/)
  // La barra de abajo sigue abriendo «Por lista».
  await page.getByRole('navigation').getByRole('link', { name: 'Listas' }).first().click()
  await expect(page).toHaveURL(/\/lists$/)
  await expect(selector(page).getByRole('button', { name: t.porLista })).toHaveAttribute('aria-pressed', 'true')
})

test('la cabecera de un grupo abre su lista, con «Lo de siempre», y volver deja «Lo que falta»', async ({ page }) => {
  await page.goto('/lists?vista=falta')
  await grupo(page, 'l1').getByRole('button', { name: t.abrirLista('Compra', 3) }).click()
  await expect(page.getByRole('heading', { name: 'Compra', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: es.listas.detalle.loDeSiempre })).toBeVisible()
  await expect(page.getByRole('button', { name: es.listas.fila.apuntarQueHaceFalta('Pan de molde') })).toBeVisible()
  await page.getByRole('button', { name: es.listas.detalle.volver }).click()
  await expect(grupos(page)).toHaveCount(6)
})

test('sin nada pendiente, un vacío que ofrece apuntar algo', async ({ page }) => {
  await sembrarDemo(page, { listItems: db.listItems.map(i => ({ ...i, completed: true })) })
  await page.goto('/lists?vista=falta')
  await expect(page.getByText(t.noFaltaNada)).toBeVisible()
  const apuntar = page.getByRole('button', { name: t.apuntarAlgo, exact: true })
  // 44 px de alto, el mínimo de la casa: con el tamaño por defecto de `Button` medía 40 (28-12-2026).
  // `e2e/movil.spec.ts` no lo veía porque en la demo siempre falta algo y este vacío no sale.
  expect((await apuntar.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await apuntar.click()
  await expect(page.getByRole('dialog', { name: t.apuntarQueFalta })).not.toHaveAttribute('inert', '')
})

test('sin listas no hay selector ni vista que elegir, y el `+` crea una lista', async ({ page }) => {
  await sembrarDemo(page, { lists: [], listItems: [] })
  await page.goto('/lists?vista=falta')
  await expect(page.getByText(t.sinListas)).toBeVisible()
  await expect(selector(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: t.nuevaLista })).toBeVisible()
})

test('nombres largos y dos listas que se llaman igual, a 390 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const largo = 'Detergente concentrado para ropa delicada de color sin perfume, el de la botella verde grande'
  await sembrarDemo(page, {
    lists: [
      { ...db.lists[0], id: 'c1', name: 'Compra' },
      { ...db.lists[0], id: 'c2', name: 'Compra', emoji: '🧺' },
      { ...db.lists[0], id: 'c3', name: 'La lista de las cosas que hay que comprar para la fiesta del cole de junio' },
      { ...db.lists[0], id: 'c4', name: 'Vacía', emoji: '📦' },
    ],
    listItems: [
      { ...db.listItems[0], id: 'i1', list_id: 'c1', text: 'Leche', quantity: 1 },
      { ...db.listItems[0], id: 'i2', list_id: 'c2', text: 'Leche', quantity: 2 },
      { ...db.listItems[0], id: 'i3', list_id: 'c3', text: largo, quantity: 1 },
      { ...db.listItems[0], id: 'i4', list_id: 'c4', text: 'Algo ya comprado', completed: true },
    ],
  })
  await page.goto('/lists?vista=falta')
  // Dos «Compra» son dos grupos, cada uno con su «Leche» y sus unidades; la lista sin nada pendiente no sale.
  await expect(grupos(page)).toHaveCount(3)
  await expect(grupo(page, 'c1').locator('[data-unidades]')).toHaveText('1')
  await expect(grupo(page, 'c2').locator('[data-unidades]')).toHaveText('2')
  await expect(grupo(page, 'c4')).toHaveCount(0)
  // El nombre largo de la cosa parte en líneas y el de la lista se recorta: nada se sale a lo ancho.
  await expect(fila(page, largo)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  const caja = (await grupo(page, 'c3').getByRole('button').first().boundingBox())!
  expect(caja.x + caja.width).toBeLessThanOrEqual(390)
})
