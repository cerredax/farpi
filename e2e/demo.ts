import type { Page } from '@playwright/test'
import { SCHEMA_VER, STORAGE_KEY } from '../src/lib/store/persist'

/** Dónde guarda la demo lo suyo en `localStorage`, para los tests que leen lo que ha quedado guardado. */
export const CLAVE_DEMO = STORAGE_KEY

/**
 * Siembra la demo con las tablas que se pasen (`{ events: [...] }`); las que no, salen de la semilla de `db.ts`.
 *
 * **No pisa lo que ya haya**: el script corre en cada carga, y un `reload` tiene que conservar lo que el test haya
 * cambiado. Y lleva la versión **de verdad** del esquema (`SCHEMA_VER`): hasta el 27-12-2026 cada archivo escribía la
 * suya a mano (`_v: 20`), y el día que la versión subiera la app habría tirado lo sembrado por viejo y el test habría
 * corrido con la demo de siempre.
 */
export async function sembrarDemo(page: Page, datos: Record<string, unknown>) {
  await page.addInitScript(([clave, version, d]) => {
    if (!localStorage.getItem(clave)) localStorage.setItem(clave, JSON.stringify({ _v: version, ...d }))
  }, [STORAGE_KEY, SCHEMA_VER, datos] as const)
}
