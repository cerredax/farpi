import { IS_DEMO_MODE } from './supabase/env'
import { pedirApi } from './supabase-repos/api-farpi'
import {
  ciudadesDeDemo,
  consultaDeCiudad,
  previsionDeDemo,
  type CiudadEncontrada,
  type TiempoDelDia,
} from './tiempo'

/**
 * El tiempo, visto desde el navegador: llama a las dos rutas propias
 * (`/api/tiempo` y `/api/tiempo/ciudades`) y **nunca** a Open-Meteo, que ni siquiera
 * está en la `connect-src` de la CSP.
 *
 * En modo demo no sale a ninguna parte: devuelve el tiempo de mentira de
 * `previsionDeDemo`, que es el mismo para la misma fecha. Es lo que permite que la
 * suite e2e (que corre en demo) pruebe la pantalla sin depender de un servidor ajeno.
 */

export async function pedirPrevisionDelLugar(lat: number, lon: number): Promise<TiempoDelDia[]> {
  if (IS_DEMO_MODE) return previsionDeDemo(new Date())
  const { dias } = await pedirApi<{ dias?: TiempoDelDia[] }>(`/api/tiempo?lat=${lat}&lon=${lon}`, undefined, 'GET')
  return Array.isArray(dias) ? dias : []
}

/** Lanza si la búsqueda falla; una búsqueda sin resultados es la lista vacía, no un fallo. */
export async function buscarCiudadesPorNombre(texto: string): Promise<CiudadEncontrada[]> {
  const consulta = consultaDeCiudad(texto)
  if (!consulta) return []
  if (IS_DEMO_MODE) return ciudadesDeDemo(consulta)
  const { ciudades } = await pedirApi<{ ciudades?: CiudadEncontrada[] }>(
    `/api/tiempo/ciudades?q=${encodeURIComponent(consulta)}`, undefined, 'GET',
  )
  return Array.isArray(ciudades) ? ciudades : []
}
