import { addDays } from 'date-fns'
import { getLocalDateString } from './date-utils'
import { normalizaParaBuscar } from './text'

/**
 * El tiempo en el calendario: todo lo que se puede saber **sin red y sin
 * navegador**. Quién pide los datos (`tiempo-openmeteo.ts`, en el servidor) y quién
 * los pinta (`ChipTiempo`) van aparte; aquí vive lo que hay en medio: qué es un
 * lugar válido, cómo se lee lo que contesta el proveedor y qué dibujo toca a cada
 * código.
 *
 * **El proveedor es Open-Meteo y se puede cambiar.** Lo único que sale de aquí hacia
 * fuera son `TiempoDelDia` y `CiudadEncontrada`, que no mencionan a nadie: quien
 * escriba otro proveedor solo tiene que devolver esas dos formas.
 */

/** A quién se le debe el dato (licencia CC BY 4.0). Ajustes lo enseña con enlace. */
export const PROVEEDOR_DEL_TIEMPO = { nombre: 'Open-Meteo.com', url: 'https://open-meteo.com/' } as const

/** Cuántos días de previsión se piden: el máximo que da Open-Meteo. */
export const DIAS_DE_PREVISION = 16

/** El nombre más largo que se guarda para una ciudad (el mismo `check` que la base). */
export const MAXIMO_NOMBRE_DE_CIUDAD = 80

/** Una ciudad elegida: lo mínimo para pedir su previsión y para decir cuál es. */
export interface LugarDelTiempo {
  nombre: string
  lat: number
  lon: number
}

/** Lo que se sabe de un día. `fecha` es la del lugar (`YYYY-MM-DD`), no la del servidor. */
export interface TiempoDelDia {
  fecha: string
  /** Código WMO, que es lo que habla Open-Meteo. Siempre uno que `estadoDelTiempo` sabe pintar. */
  codigo: number
  max: number
  min: number
  /** Probabilidad máxima de precipitación del día, en %. `null` si el proveedor no la da. */
  lluvia: number | null
}

/** Una ciudad de la lista que sale al buscar. */
export interface CiudadEncontrada {
  nombre: string
  /** Para distinguir dos con el mismo nombre: «Provincia de Madrid, España». */
  zona: string
  lat: number
  lon: number
}

/** La previsión de un lugar, por fecha, que es como la buscan las vistas. */
export type TiempoPorDia = Record<string, TiempoDelDia>

export const SIN_TIEMPO: TiempoPorDia = {}

const esNumero = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const texto = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.trim() : null)

/**
 * Dos decimales (unos 1,1 km). Una ciudad no necesita más, y así dos familias de la
 * misma ciudad piden la misma URL y comparten la respuesta guardada del servidor.
 */
export function redondearCoordenada(n: number): number {
  return Math.round(n * 100) / 100 || 0 // `|| 0` por el -0
}

/**
 * Un lugar, o `null` si lo que llega no lo es. Es la única puerta: la usan la
 * escritura en la base, las rutas API y la lectura de la familia, para que ninguna
 * confíe en lo que le llega.
 */
export function lugarValido(entrada: unknown): LugarDelTiempo | null {
  if (!entrada || typeof entrada !== 'object') return null
  const { nombre, lat, lon } = entrada as Record<string, unknown>
  if (typeof nombre !== 'string') return null
  const limpio = nombre.trim().replace(/\s+/g, ' ')
  if (!limpio || limpio.length > MAXIMO_NOMBRE_DE_CIUDAD) return null
  if (!esNumero(lat) || !esNumero(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return { nombre: limpio, lat: redondearCoordenada(lat), lon: redondearCoordenada(lon) }
}

/** La ciudad de una familia, o `null` si no tiene (o si la fila no trae las tres columnas). */
export function lugarDeLaFamilia(
  familia: { weather_city?: string | null; weather_lat?: number | null; weather_lon?: number | null } | null | undefined,
): LugarDelTiempo | null {
  if (!familia) return null
  return lugarValido({ nombre: familia.weather_city, lat: familia.weather_lat, lon: familia.weather_lon })
}

/**
 * Las coordenadas de `?lat=…&lon=…`. **No vale `Number(params.get('lat'))`**: con el
 * parámetro ausente da `Number(null)`, que es 0, y pediría la previsión del golfo de
 * Guinea sin quejarse.
 */
export function coordenadasDeLaPeticion(params: URLSearchParams): { lat: number; lon: number } | null {
  const leer = (clave: string): number | null => {
    const crudo = params.get(clave)
    if (crudo === null || crudo.trim() === '') return null
    const n = Number(crudo)
    return Number.isFinite(n) ? n : null
  }
  const lat = leer('lat')
  const lon = leer('lon')
  if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return { lat: redondearCoordenada(lat), lon: redondearCoordenada(lon) }
}

/** El texto que se busca, o `null` si es demasiado corto (Open-Meteo no contesta a una letra) o largo. */
export function consultaDeCiudad(entrada: string | null | undefined): string | null {
  const limpio = (entrada ?? '').trim().replace(/\s+/g, ' ')
  return limpio.length >= 2 && limpio.length <= 60 ? limpio : null
}

// ─── Qué dibujo toca ─────────────────────────────────────────────────────────

/** Los estados que sabe decir la interfaz. Sus textos, en `calendario.tiempo.estados`. */
export type EstadoDelTiempo =
  | 'despejado' | 'pocasNubes' | 'nubesYClaros' | 'cubierto' | 'niebla' | 'llovizna'
  | 'lluvia' | 'nieve' | 'chubascos' | 'chubascosDeNieve' | 'tormenta'

/** Los códigos WMO que usa Open-Meteo, agrupados como los agrupa su documentación. */
const ESTADO_POR_CODIGO: Record<number, EstadoDelTiempo> = {
  0: 'despejado', 1: 'pocasNubes', 2: 'nubesYClaros', 3: 'cubierto',
  45: 'niebla', 48: 'niebla',
  51: 'llovizna', 53: 'llovizna', 55: 'llovizna', 56: 'llovizna', 57: 'llovizna',
  61: 'lluvia', 63: 'lluvia', 65: 'lluvia', 66: 'lluvia', 67: 'lluvia',
  71: 'nieve', 73: 'nieve', 75: 'nieve', 77: 'nieve',
  80: 'chubascos', 81: 'chubascos', 82: 'chubascos',
  85: 'chubascosDeNieve', 86: 'chubascosDeNieve',
  95: 'tormenta', 96: 'tormenta', 99: 'tormenta',
}

const EMOJI_POR_ESTADO: Record<EstadoDelTiempo, string> = {
  despejado: '☀️', pocasNubes: '🌤️', nubesYClaros: '⛅', cubierto: '☁️', niebla: '🌫️',
  llovizna: '🌦️', lluvia: '🌧️', nieve: '🌨️', chubascos: '🌦️', chubascosDeNieve: '🌨️', tormenta: '⛈️',
}

/**
 * Qué dibujo y qué palabra lleva un código, o `null` si no se conoce. **El dibujo
 * nunca va solo**: el estado se dice también con palabras (`title` y `aria-label` del
 * chip), porque un emoji no se lee igual en todos los móviles.
 */
export function estadoDelTiempo(codigo: number): { estado: EstadoDelTiempo; emoji: string } | null {
  const estado = ESTADO_POR_CODIGO[codigo]
  return estado ? { estado, emoji: EMOJI_POR_ESTADO[estado] } : null
}

/** Desde qué probabilidad merece decirse «lluvia» en el detalle del día. Por debajo es ruido. */
export const LLUVIA_QUE_SE_DICE = 20

// ─── Leer lo que contesta el proveedor ───────────────────────────────────────

const FECHA = /^\d{4}-\d{2}-\d{2}$/

/**
 * La previsión diaria de la respuesta de Open-Meteo (`/v1/forecast?daily=…`).
 *
 * **Lo que viene de fuera se lee con desconfianza**: una respuesta con otra forma
 * da lista vacía y no una excepción, y un día al que le falta algo (o con un código
 * que no se sabe pintar) se salta en vez de enseñar «NaN°». Que no haya tiempo es un
 * estado normal de la pantalla; que reviente, no.
 */
export function leerPrevision(json: unknown): TiempoDelDia[] {
  const diario = (json as { daily?: unknown } | null)?.daily
  if (!diario || typeof diario !== 'object') return []
  const d = diario as Record<string, unknown>
  const { time, weather_code, temperature_2m_max, temperature_2m_min, precipitation_probability_max } = d
  if (!Array.isArray(time) || !Array.isArray(weather_code)
    || !Array.isArray(temperature_2m_max) || !Array.isArray(temperature_2m_min)) return []

  const dias: TiempoDelDia[] = []
  time.forEach((fecha: unknown, i: number) => {
    const codigo = weather_code[i]
    const max = temperature_2m_max[i]
    const min = temperature_2m_min[i]
    const lluvia = Array.isArray(precipitation_probability_max) ? precipitation_probability_max[i] : null
    if (typeof fecha !== 'string' || !FECHA.test(fecha)) return
    if (!esNumero(codigo) || !esNumero(max) || !esNumero(min) || !estadoDelTiempo(codigo)) return
    dias.push({
      fecha,
      codigo,
      max: Math.round(max) || 0,
      min: Math.round(min) || 0,
      lluvia: esNumero(lluvia) ? Math.round(lluvia) : null,
    })
  })
  return dias
}

/** Las ciudades que se enseñan como mucho: más no caben en una pantalla de móvil. */
const MAXIMO_DE_CIUDADES = 6

/**
 * Las ciudades de la respuesta del geocoding (`/v1/search`).
 *
 * - **Sin `results` es «no hay nada»**, no un error: la API contesta 200 y un objeto
 *   sin esa clave cuando no encuentra (se comprobó con «zzzzqqq»).
 * - **Solo poblaciones** (`feature_code` que empieza por `PPL`): buscando «Logroño»
 *   también devuelve el aeropuerto.
 * - Se quitan las repetidas (mismo nombre y misma zona): «Las Palmas» sale dos veces
 *   y en la lista serían dos filas iguales.
 */
export function leerCiudades(json: unknown): CiudadEncontrada[] {
  const resultados = (json as { results?: unknown } | null)?.results
  if (!Array.isArray(resultados)) return []

  const vistas = new Set<string>()
  const ciudades: CiudadEncontrada[] = []
  for (const r of resultados) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    const nombre = texto(o.name)
    if (!nombre || !esNumero(o.latitude) || !esNumero(o.longitude)) continue
    if (typeof o.feature_code === 'string' && !o.feature_code.startsWith('PPL')) continue

    const zona = [texto(o.admin2) ?? texto(o.admin1), texto(o.country)].filter(Boolean).join(', ')
    const clave = `${nombre}|${zona}`
    if (vistas.has(clave)) continue
    vistas.add(clave)

    const lugar = lugarValido({ nombre, lat: o.latitude, lon: o.longitude })
    if (!lugar) continue
    ciudades.push({ nombre: lugar.nombre, zona, lat: lugar.lat, lon: lugar.lon })
    if (ciudades.length === MAXIMO_DE_CIUDADES) break
  }
  return ciudades
}

/** La lista de días como el mapa que usan las vistas: `tiempo['2026-12-23']`. */
export function tiempoPorDia(dias: TiempoDelDia[]): TiempoPorDia {
  return Object.fromEntries(dias.map(d => [d.fecha, d]))
}

// ─── Modo demo ───────────────────────────────────────────────────────────────

/**
 * En modo demo **no se sale a la red** (la suite e2e corre ahí, y una prueba que
 * depende de un servidor ajeno es una prueba que falla los días que ese servidor
 * está lento). Esto es el tiempo de mentira: **el mismo para la misma fecha**, para
 * que un test pueda calcular lo que debe ver sin repetir la cuenta a mano.
 */
export function previsionDeDemo(desde: Date, dias = DIAS_DE_PREVISION): TiempoDelDia[] {
  const codigos = [1, 0, 2, 3, 61, 80, 2, 0, 45, 63, 95, 1, 71, 3, 0, 2]
  return Array.from({ length: dias }, (_, i) => {
    const fecha = getLocalDateString(addDays(desde, i))
    const n = Number(fecha.replaceAll('-', ''))
    const codigo = codigos[n % codigos.length]
    const max = 12 + (n % 9)
    return {
      fecha,
      codigo,
      max,
      min: max - 4 - (n % 3),
      lluvia: [61, 63, 80, 95, 71].includes(codigo) ? 40 + (n % 50) : n % 15,
    }
  })
}

const CIUDADES_DE_DEMO: CiudadEncontrada[] = [
  { nombre: 'Madrid', zona: 'Provincia de Madrid, España', lat: 40.42, lon: -3.7 },
  { nombre: 'Barcelona', zona: 'Provincia de Barcelona, España', lat: 41.39, lon: 2.16 },
  { nombre: 'Valencia', zona: 'Provincia de Valencia, España', lat: 39.47, lon: -0.38 },
  { nombre: 'Sevilla', zona: 'Provincia de Sevilla, España', lat: 37.39, lon: -5.98 },
  { nombre: 'Zaragoza', zona: 'Provincia de Zaragoza, España', lat: 41.66, lon: -0.88 },
  { nombre: 'Málaga', zona: 'Provincia de Málaga, España', lat: 36.72, lon: -4.42 },
  { nombre: 'Bilbao', zona: 'Provincia de Vizcaya, España', lat: 43.26, lon: -2.93 },
]

/** La búsqueda de ciudades del modo demo: una lista corta, sin tildes ni mayúsculas. */
export function ciudadesDeDemo(consulta: string): CiudadEncontrada[] {
  const buscada = normalizaParaBuscar(consulta.trim())
  if (!buscada) return []
  return CIUDADES_DE_DEMO.filter(c => normalizaParaBuscar(c.nombre).includes(buscada))
}
