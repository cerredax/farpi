import { test, expect } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROUTES } from '@/lib/constants'
import { PARAMETRO_VISTA_DE_LISTAS, vistaDeListas } from '@/lib/selectors'

// Los atajos del icono (`shortcuts`): los lee el navegador al instalar la PWA y
// Bubblewrap al generar la app de Google Play, y ninguno de los dos avisa si uno
// apunta a una ruta que ya no existe o a un icono que no está: el atajo sale
// roto, o no sale, en el móvil de alguien.

interface Icono { src: string; sizes: string; type: string; purpose?: string }
interface Atajo { name: string; short_name?: string; url: string; icons: Icono[] }

const manifiesto = JSON.parse(readFileSync('public/manifest.json', 'utf8')) as { scope: string; shortcuts: Atajo[] }

/** Ancho y alto de un PNG, de su cabecera IHDR. */
function medidaPng(ruta: string): string {
  const bytes = readFileSync(ruta)
  expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG')
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`
}

test('los atajos son «Lo que falta» y «Calendario» y abren su pantalla', () => {
  expect(manifiesto.shortcuts.map(a => a.name)).toEqual(['Lo que falta', 'Calendario'])
  const [falta, calendario] = manifiesto.shortcuts.map(a => new URL(a.url, 'https://www.farpi.app'))

  expect(falta.pathname).toBe(ROUTES.lists)
  expect(vistaDeListas(falta.searchParams.get(PARAMETRO_VISTA_DE_LISTAS))).toBe('falta')
  expect(calendario.pathname).toBe(ROUTES.calendar)
})

test('cada atajo cabe en el ámbito, con nombre corto de lanzador y un icono any y otro maskable que existen', () => {
  for (const atajo of manifiesto.shortcuts) {
    expect(atajo.url.startsWith(manifiesto.scope)).toBe(true)
    // Bubblewrap recorta el nombre corto a 12 caracteres si no se le da.
    expect((atajo.short_name ?? atajo.name).length).toBeLessThanOrEqual(12)
    expect(atajo.icons.map(i => i.purpose).sort()).toEqual(['any', 'maskable'])

    for (const icono of atajo.icons) {
      const ruta = join('public', icono.src)
      expect(existsSync(ruta), icono.src).toBe(true)
      expect(icono.type).toBe('image/png')
      // Bubblewrap descarta los de menos de 96 px.
      expect(Number(icono.sizes.split('x')[0])).toBeGreaterThanOrEqual(96)
      expect(medidaPng(ruta), icono.src).toBe(icono.sizes)
    }
  }
})
