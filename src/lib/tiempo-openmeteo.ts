import {
  DIAS_DE_PREVISION,
  leerCiudades,
  leerHoras,
  leerPrevision,
  type CiudadEncontrada,
  type Prevision,
} from './tiempo'

/**
 * Open-Meteo, **solo desde el servidor**. Es el único archivo que sabe cómo se llama
 * el proveedor y qué URLs tiene; lo que sale de aquí son las formas de `tiempo.ts`.
 *
 * Por qué no desde el navegador (que Open-Meteo lo permite: contesta con
 * `access-control-allow-origin: *`, se comprobó el 23-12-2026): abrir `connect-src`
 * en una app que guarda DNI e informes médicos solo para pintar un emoji sería
 * pagar mucho por poco, y cada móvil de la casa mandaría su IP a un tercero. Así
 * sale una sola petición del servidor por ciudad cada media hora.
 *
 * Es la API gratuita: **solo uso no comercial**, sin garantías de servicio y con
 * tope de 600 llamadas por minuto y 10.000 al día. Una app privada de una familia no
 * se acerca; si Farpi llevara publicidad o cobrara, habría que pasar al plan de pago
 * o cambiar de proveedor. https://open-meteo.com/en/terms
 */

const URL_PREVISION = 'https://api.open-meteo.com/v1/forecast'
const URL_BUSQUEDA = 'https://geocoding-api.open-meteo.com/v1/search'

/** Lo que se espera a Open-Meteo antes de dejar al calendario sin tiempo. Contesta en ~250 ms. */
const LIMITE_MS = 5000

async function pedirJson(url: URL): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(LIMITE_MS), cache: 'no-store' })
  if (!res.ok) throw new Error(`Open-Meteo contestó HTTP ${res.status}`)
  return res.json()
}

/**
 * La previsión de 16 días de un lugar y, de los primeros, hora a hora. Lanza si el
 * proveedor falla o contesta algo que no es una previsión.
 *
 * **Es una sola petición**: `daily` y `hourly` viajan juntos. Open-Meteo no deja pedir
 * menos horas que días (las 384 de los 16 son ~11 KB y 0,26 s, medido el 23-12-2026), así
 * que el recorte a los primeros días (`DIAS_CON_HORAS`) se hace aquí (`leerHoras`) y no en la URL.
 */
export async function pedirPrevision(lat: number, lon: number): Promise<Prevision> {
  const url = new URL(URL_PREVISION)
  url.searchParams.set('latitude', String(lat))
  url.searchParams.set('longitude', String(lon))
  url.searchParams.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max')
  url.searchParams.set('hourly', 'weather_code,temperature_2m,precipitation_probability')
  // `auto` pone las fechas en la zona horaria del lugar, que con `daily` es obligatorio.
  url.searchParams.set('timezone', 'auto')
  url.searchParams.set('forecast_days', String(DIAS_DE_PREVISION))

  const json = await pedirJson(url)
  const dias = leerPrevision(json)
  // Una respuesta 200 sin un solo día es un fallo disfrazado: que no se guarde.
  if (dias.length === 0) throw new Error('Open-Meteo no devolvió ningún día')
  // Sin horas (o con otra forma) no se falla: se queda el resumen de cada día.
  return { dias, horas: leerHoras(json) }
}

/**
 * Las ciudades que coinciden con un texto, en el idioma pedido.
 *
 * Se piden diez y se enseñan seis (`leerCiudades`): entre los diez entran
 * aeropuertos y otros sitios que no son una población y se descartan después.
 */
export async function buscarCiudades(consulta: string, idioma: 'es' | 'en'): Promise<CiudadEncontrada[]> {
  const url = new URL(URL_BUSQUEDA)
  url.searchParams.set('name', consulta)
  url.searchParams.set('count', '10')
  url.searchParams.set('language', idioma)
  url.searchParams.set('format', 'json')
  return leerCiudades(await pedirJson(url))
}

// ─── Lo ya pedido, en memoria ────────────────────────────────────────────────

/** Cuánto vale una previsión antes de pedirla otra vez. */
const VALIDEZ_MS = 30 * 60 * 1000
/** Hasta cuándo se sirve una vieja si el proveedor falla: casi siempre es la de hoy. */
const TOPE_DE_LO_VIEJO_MS = 6 * 60 * 60 * 1000
/** Un tope para que la memoria no crezca: hay una entrada por ciudad, no por petición. */
const MAXIMO_GUARDADAS = 100

const guardadas = new Map<string, { cuando: number; prevision: Prevision }>()

/**
 * La previsión de un lugar, de la memoria si es reciente.
 *
 * Vive **en memoria del proceso** y no en la caché de datos de Next, como la medida
 * de `/api/salud`: si Vercel levanta otra instancia pide otra vez, que es el lado
 * bueno del error, y no depende de cómo trate Next los `fetch`. La clave son las
 * coordenadas ya redondeadas, así que dos familias de la misma ciudad comparten
 * entrada.
 *
 * **Si el proveedor falla y hay una previsión de hace menos de seis horas, se sirve
 * esa**: el tiempo de esta mañana a mediodía sigue siendo útil, y un chip que
 * parpadea con cada fallo ajeno no lo es.
 */
export async function previsionDe(lat: number, lon: number, ahora = Date.now()): Promise<Prevision> {
  const clave = `${lat},${lon}`
  const guardada = guardadas.get(clave)
  if (guardada && ahora - guardada.cuando < VALIDEZ_MS) return guardada.prevision

  try {
    const prevision = await pedirPrevision(lat, lon)
    if (!guardadas.has(clave) && guardadas.size >= MAXIMO_GUARDADAS) {
      const masAntigua = guardadas.keys().next().value
      if (masAntigua !== undefined) guardadas.delete(masAntigua)
    }
    guardadas.set(clave, { cuando: ahora, prevision })
    return prevision
  } catch (err) {
    if (guardada && ahora - guardada.cuando < TOPE_DE_LO_VIEJO_MS) return guardada.prevision
    throw err
  }
}

/** Vacía lo guardado. Solo lo usan las pruebas. */
export function olvidarPrevisiones(): void {
  guardadas.clear()
}
