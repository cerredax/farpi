import { test, expect, type Page } from '@playwright/test'
import { db } from '../src/lib/store/db'

// El buscador de Notas, Tareas y Documentos va **siempre** (24-12-2026), también con una nota, ninguna tarea o un
// documento: antes se ocultaba por debajo de tres y en su lugar salía la cuenta («1 nota de la familia», «0 tareas…»),
// que en el móvil era lo único de la fila. Igual que en Listas: un campo «Buscar…» y el `+`, sin la cuenta.
//
// Notas, Documentos, Cumpleaños, **Tareas y Listas** no llevan cuenta (24-12-2026): solo buscador y `+`. Solo Comidas y
// Finanzas conservan su resumen (`ViewHeader`).

const CLAVE = 'farpi_store_v1'

async function sembrarPoco(page: Page) {
  await page.addInitScript(([clave, d]) => {
    if (!localStorage.getItem(clave as string)) localStorage.setItem(clave as string, JSON.stringify({ _v: 20, ...(d as object) }))
  }, [CLAVE, { notes: db.notes.slice(0, 1), tasks: [], documents: db.documents.slice(0, 1) }] as const)
}

const PANTALLAS = [
  { ruta: '/notes', buscar: 'Buscar notas', resumen: /^\d+ notas? de la familia$/ },
  { ruta: '/tasks', buscar: 'Buscar tareas', resumen: /^\d+ tareas? de la familia$/ },
  { ruta: '/docs', buscar: 'Buscar documentos', resumen: /^\d+ documentos? guardados?$/ },
]

for (const { ruta, buscar, resumen } of PANTALLAS) {
  test(`${ruta}: con casi nada guardado hay buscador «Buscar…» y no la cuenta`, async ({ page }) => {
    await sembrarPoco(page)
    await page.goto(ruta)
    const campo = page.getByRole('searchbox', { name: buscar })
    await expect(campo).toBeVisible()
    await expect(campo).toHaveAttribute('placeholder', 'Buscar…')
    // La cuenta no existe en ninguna de las tres.
    await expect(page.getByText(resumen)).toHaveCount(0)
    // Escribir algo que no está no rompe nada: dice que no hay coincidencias o sigue vacío.
    await campo.fill('zzz')
    await expect(campo).toHaveValue('zzz')
  })
}

test.describe('en escritorio', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })

  test('/lists: tampoco lleva cuenta («N listas de la familia»), con buscador o sin él', async ({ page }) => {
    await page.goto('/lists')
    await expect(page.getByRole('heading', { name: 'Listas' }).first()).toBeVisible()
    await expect(page.getByText(/listas? de la familia/)).toHaveCount(0)
  })

  for (const { ruta, buscar, resumen } of PANTALLAS) {
    test(`${ruta}: sin cuenta, el buscador queda a la izquierda y el + a la derecha`, async ({ page }) => {
      await sembrarPoco(page)
      await page.goto(ruta)
      await expect(page.getByText(resumen)).toHaveCount(0)
      const campo = await page.getByRole('searchbox', { name: buscar }).boundingBox()
      const mas = await page.locator('header ~ main button, main button').filter({ has: page.locator('svg.lucide-plus') }).first().boundingBox()
      expect(campo && mas).toBeTruthy()
      // Sin cuenta, el buscador ocupa todo lo que deja el `+`, que cierra la fila por la derecha.
      expect(campo!.x).toBeLessThan(400)
      expect(mas!.x + mas!.width).toBeGreaterThan(1440 - 260)
      expect(campo!.width, 'el buscador se estira hasta el `+`').toBeGreaterThan(600)
      expect(mas!.x - (campo!.x + campo!.width), 'sin hueco entre buscador y `+`').toBeLessThanOrEqual(24)
    })
  }
})
