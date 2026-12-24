import { test, expect, type Page } from '@playwright/test'
import { db } from '../src/lib/store/db'

// El buscador de Notas, Tareas y Documentos va **siempre** (24-12-2026), también con una nota, ninguna tarea o un
// documento: antes se ocultaba por debajo de tres y en su lugar salía la cuenta («1 nota de la familia», «0 tareas…»),
// que en el móvil era lo único de la fila. Igual que en Listas: un campo «Buscar…» y el `+`, sin la cuenta.
//
// En el móvil el resumen se calla porque el buscador ya ocupa su sitio (`ViewHeader`); en escritorio sigue a su izquierda.

const CLAVE = 'farpi_store_v1'

async function sembrarPoco(page: Page) {
  await page.addInitScript(([clave, d]) => {
    if (!localStorage.getItem(clave as string)) localStorage.setItem(clave as string, JSON.stringify({ _v: 20, ...(d as object) }))
  }, [CLAVE, { notes: db.notes.slice(0, 1), tasks: [], documents: db.documents.slice(0, 1) }] as const)
}

const PANTALLAS = [
  { ruta: '/notes', buscar: 'Buscar notas', resumen: /^1 nota de la familia$/ },
  { ruta: '/tasks', buscar: 'Buscar tareas', resumen: /^0 tareas de la familia$/ },
  { ruta: '/docs', buscar: 'Buscar documentos', resumen: /^1 documento guardado$/ },
]

for (const { ruta, buscar, resumen } of PANTALLAS) {
  test(`${ruta}: con casi nada guardado hay buscador «Buscar…» y no la cuenta`, async ({ page }) => {
    await sembrarPoco(page)
    await page.goto(ruta)
    const campo = page.getByRole('searchbox', { name: buscar })
    await expect(campo).toBeVisible()
    await expect(campo).toHaveAttribute('placeholder', 'Buscar…')
    // En el móvil la cuenta no se ve: el buscador ocupa su sitio.
    await expect(page.getByText(resumen)).toBeHidden()
    // Escribir algo que no está no rompe nada: dice que no hay coincidencias o sigue vacío.
    await campo.fill('zzz')
    await expect(campo).toHaveValue('zzz')
  })
}

test.describe('en escritorio', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })

  test('el buscador va junto a la cuenta, que sigue a su izquierda', async ({ page }) => {
    await sembrarPoco(page)
    await page.goto('/notes')
    await expect(page.getByRole('searchbox', { name: 'Buscar notas' })).toBeVisible()
    await expect(page.getByText('1 nota de la familia')).toBeVisible()
  })
})
