import { IS_DEMO_MODE } from './supabase/env'
import { fechaDeDemo } from './store/persist'
import { pedirApi } from './supabase-repos/api-farpi'
import {
  CLAVE_TIEMPO_DE_EJEMPLO,
  ciudadesDeDemo,
  consultaDeCiudad,
  horasDeDemoDe,
  previsionDeDemo,
  type CiudadEncontrada,
  type Prevision,
  type TiempoDeLaHora,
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

export async function pedirPrevisionDelLugar(lat: number, lon: number): Promise<Prevision> {
  if (IS_DEMO_MODE) {
    const ejemplo = previsionDeEjemplo()
    if (ejemplo) return ejemplo
    const dias = previsionDeDemo(new Date())
    // El día de estreno, la lluvia de 16 a 19 coincide con la reunión de las 18:30.
    if (dias[0].fecha === fechaDeDemo) {
      dias[0] = { ...dias[0], codigo: 61, lluvia: 57 }
    }
    return { dias, horas: horasDeDemoDe(dias) }
  }
  const { dias, horas } = await pedirApi<{ dias?: TiempoDelDia[]; horas?: TiempoDeLaHora[] }>(
    `/api/tiempo?lat=${lat}&lon=${lon}`, undefined, 'GET',
  )
  // `horas` puede faltar: una respuesta guardada en el dispositivo antes de que existieran.
  return { dias: Array.isArray(dias) ? dias : [], horas: Array.isArray(horas) ? horas : [] }
}

/** La previsión de ejemplo del modo demo (`CLAVE_TIEMPO_DE_EJEMPLO`), o `null` si no hay o no se lee. */
function previsionDeEjemplo(): Prevision | null {
  try {
    const guardada = JSON.parse(localStorage.getItem(CLAVE_TIEMPO_DE_EJEMPLO) ?? 'null')
    return guardada && Array.isArray(guardada.dias) && Array.isArray(guardada.horas)
      ? { dias: guardada.dias, horas: guardada.horas }
      : null
  } catch {
    return null
  }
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
