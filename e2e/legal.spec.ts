import { test, expect, type Page } from '@playwright/test'
import { CLAVE_TERMINOS_DEMO } from '../src/lib/mock-repos'
import { TERMS_VERSION } from '../src/lib/legal'
import { plantillaDemo } from '../src/lib/store/db'
import { sembrarDemo, CLAVE_DEMO } from './demo'

// Lo que se añadió con la revisión legal del 28-12-2026: la puerta de los Términos, las dos formas de borrar un
// documento y las tres páginas públicas. Todo en modo demo: aquí no hay Supabase ni Drive de verdad.

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

/** Una cuenta que aceptó una versión anterior: en la demo, la clave guardada con otra fecha. */
async function conTerminosViejos(page: Page) {
  await page.addInitScript(([clave]) => {
    if (!sessionStorage.getItem('ya-sembrado')) {
      localStorage.setItem(clave, '2000-01-01')
      sessionStorage.setItem('ya-sembrado', '1')
    }
  }, [CLAVE_TERMINOS_DEMO] as const)
}

test.describe('la puerta de los Términos', () => {
  test('sin aceptar la versión vigente no se entra, y aceptarla queda guardado', async ({ page }) => {
    await conTerminosViejos(page)
    await page.goto('/home')

    await expect(page.getByRole('heading', { level: 1, name: 'Antes de seguir' })).toBeVisible()
    // La app no se monta detrás: ni la barra de abajo.
    await expect(page.getByRole('link', { name: 'Inicio' })).toHaveCount(0)

    // Los textos se abren en otra pestaña, para no perder la pantalla.
    for (const [nombre, ruta] of [['Términos de servicio', '/terminos'], ['Política de privacidad', '/privacidad'], ['Borrar tu cuenta', '/borrar-cuenta']]) {
      const enlace = page.getByRole('link', { name: nombre, exact: true })
      await expect(enlace).toHaveAttribute('href', ruta)
      await expect(enlace).toHaveAttribute('target', '_blank')
    }
    await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible()

    // La casilla sale sin marcar, y sin ella no se acepta.
    const edad = page.getByRole('checkbox', { name: 'Tengo 18 años o más' })
    await expect(edad).not.toBeChecked()
    await page.getByRole('button', { name: 'Aceptar y seguir' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'años' })).toHaveText('Para usar Farpi tienes que tener 18 años o más.')
    expect(await page.evaluate(c => localStorage.getItem(c), CLAVE_TERMINOS_DEMO)).toBe('2000-01-01')

    await edad.check()
    await page.getByRole('button', { name: 'Aceptar y seguir' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Antes de seguir' })).toHaveCount(0)
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Inicio' })).toBeVisible()
    expect(await page.evaluate(c => localStorage.getItem(c), CLAVE_TERMINOS_DEMO)).toBe(TERMS_VERSION)

    // Y no se vuelve a pedir.
    await page.reload()
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Inicio' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Antes de seguir' })).toHaveCount(0)
  })

  test('la pantalla cabe a 390 px y todo se toca con el dedo', async ({ page }) => {
    await conTerminosViejos(page)
    await page.goto('/calendar')
    await expect(page.getByRole('heading', { level: 1, name: 'Antes de seguir' })).toBeVisible()

    const medidas = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      ancho: document.documentElement.clientWidth,
      cortos: [...document.querySelectorAll('button, a[href], input')]
        .filter(el => {
          const r = el.getBoundingClientRect()
          if (r.width === 0 || r.height === 0) return false
          if (getComputedStyle(el).display === 'inline') return false
          return r.width < 44 || r.height < 44
        })
        .map(el => `${el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 30) || el.tagName}`),
    }))
    expect(medidas.scroll).toBeLessThanOrEqual(medidas.ancho + 1)
    expect(medidas.cortos).toEqual([])
  })
})

test.describe('borrar un documento', () => {
  async function abrirYPreguntar(page: Page, nombre: string) {
    await page.goto('/docs')
    await page.getByRole('button', { name: `Editar la ficha de «${nombre}»` }).click()
    await page.getByRole('button', { name: 'Eliminar documento' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Eliminar documento' })
    await expect(dialogo).toBeVisible()
    return dialogo
  }

  test('uno que subiste tú ofrece las dos acciones, y quitarlo de Farpi se guarda', async ({ page }) => {
    const dialogo = await abrirYPreguntar(page, 'Seguro del coche')
    await expect(dialogo).toContainText('El archivo está en tu Google Drive.')
    await expect(dialogo.getByRole('button', { name: 'Eliminar también de mi Google Drive' })).toBeVisible()

    await dialogo.getByRole('button', { name: 'Quitar de Farpi' }).click()
    await expect(page.getByRole('button', { name: 'Editar la ficha de «Seguro del coche»' })).toHaveCount(0)
    // Solo la ficha: «Seguro del coche» es también un gasto fijo de la demo, y ese se queda.
    await expect.poll(async () => {
      const guardado = JSON.parse(await page.evaluate(c => localStorage.getItem(c) ?? '{}', CLAVE_DEMO))
      return (guardado.documents ?? []).map((d: { id: string }) => d.id)
    }).not.toContain('d3')
    const guardado = JSON.parse(await page.evaluate(c => localStorage.getItem(c) ?? '{}', CLAVE_DEMO))
    expect(guardado.documents.map((d: { id: string }) => d.id)).toContain('d4')
  })

  test('uno que subió otra persona solo se quita de Farpi', async ({ page }) => {
    // El mismo documento de la semilla, subido por otra persona de la familia.
    await sembrarDemo(page, {
      documents: plantillaDemo.documents.map(d => d.id === 'd3' ? { ...d, storage_owner: 'u2', created_by: 'u2' } : d),
    })
    const dialogo = await abrirYPreguntar(page, 'Seguro del coche')
    await expect(dialogo).toContainText('sigue en el Google Drive de quien lo subió')
    await expect(dialogo.getByRole('button', { name: 'Eliminar también de mi Google Drive' })).toHaveCount(0)
    await expect(dialogo.getByRole('button', { name: 'Quitar de Farpi' })).toBeVisible()

    // Cancelar no borra nada.
    await dialogo.getByRole('button', { name: 'Cancelar' }).click()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Editar la ficha de «Seguro del coche»' })).toBeVisible()
  })
})

test.describe('las páginas legales', () => {
  const PAGINAS = [
    { ruta: '/terminos', titulo: 'Términos de servicio', ancla: 'familias-y-quien-ve-que', enlaces: ['/privacidad', '/borrar-cuenta'] },
    { ruta: '/privacidad', titulo: 'Política de privacidad', ancla: 'datos-de-otras-personas', enlaces: ['/borrar-cuenta'] },
    { ruta: '/borrar-cuenta', titulo: 'Borrar tu cuenta', ancla: 'que-se-queda-y-por-que', enlaces: ['/privacidad'] },
  ]

  for (const { ruta, titulo, ancla, enlaces } of PAGINAS) {
    test(`${ruta}: índice, anclas y enlaces cruzados`, async ({ page }) => {
      await page.goto(ruta)
      await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
      await expect(page.getByText('Última actualización: 28 de diciembre de 2026')).toBeVisible()

      const indice = page.getByRole('navigation', { name: 'Secciones de esta página' })
      const entrada = indice.locator(`a[href="#${ancla}"]`)
      await expect(entrada).toHaveCount(1)
      await entrada.click()
      await expect(page.locator(`section#${ancla}`)).toBeInViewport()

      // Cada entrada del índice lleva a una sección que existe.
      const huecos = await page.evaluate(() =>
        [...document.querySelectorAll('nav[aria-label="Secciones de esta página"] a')]
          .map(a => a.getAttribute('href')!.slice(1))
          .filter(id => !document.getElementById(id)))
      expect(huecos).toEqual([])

      for (const destino of enlaces) {
        await expect(page.locator(`main a[href="${destino}"], div a[href="${destino}"]`).first()).toBeAttached()
      }
      await expect(page.locator('a[href^="mailto:cerredax@gmail.com"]').first()).toBeVisible()
      // Sin promesas absolutas que el producto no cumple.
      await expect(page.locator('body')).not.toContainText(/vosotros y nadie más|solo tu familia puede|os lo lleváis todo/i)
    })
  }
})
