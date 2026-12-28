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
 * fuera son `TiempoDelDia`, `TiempoDeLaHora` (con `Prevision`, que las junta) y
 * `CiudadEncontrada`, que no mencionan a nadie: quien escriba otro proveedor solo tiene
 * que devolver esas formas.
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

/**
 * Cuántos días llevan el tiempo **hora a hora**: hoy y los tres siguientes. Más allá la
 * previsión por horas se afina poco (un 2 % a las 17 h del día 9 no dice nada que no
 * diga ya el día entero), así que el resto de la quincena se queda con su resumen.
 *
 * Fueron tres hasta el 28-12-2026; el cuarto se añadió a sabiendas de que a cuatro días
 * la hora exacta de la lluvia acierta menos: sirve para ver venir el fin de semana desde
 * el jueves. Open-Meteo da las horas de los dieciséis días, así que es solo este número.
 */
export const DIAS_CON_HORAS = 4

/** Lo que se sabe de una hora. `fecha` es la del lugar, igual que en `TiempoDelDia`. */
export interface TiempoDeLaHora {
  fecha: string
  /** De 0 a 23, la del reloj del lugar. */
  hora: number
  /** Código WMO: siempre uno que `estadoDelTiempo` sabe pintar. */
  codigo: number
  temp: number
  /** Probabilidad de precipitación de esa hora, en %. `null` si el proveedor no la da. */
  lluvia: number | null
}

/** Lo que pide el servidor y lo que sirve la ruta: los días y, de los primeros, las horas. */
export interface Prevision {
  dias: TiempoDelDia[]
  horas: TiempoDeLaHora[]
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

/** Las horas de cada día, por fecha y en orden: `horas['2026-12-23'][0]` es la de las 00:00. */
export type TiempoPorHora = Record<string, TiempoDeLaHora[]>

export const SIN_HORAS: TiempoPorHora = {}

/** Lo que usan las vistas: los días y las horas, por fecha. */
export interface PrevisionPorFecha {
  dias: TiempoPorDia
  horas: TiempoPorHora
}

/** Una sola referencia para «no hay nada»: un `useState` que recibe otra distinta cada vez se repinta sin parar. */
export const SIN_PREVISION: PrevisionPorFecha = { dias: SIN_TIEMPO, horas: SIN_HORAS }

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

// **La niebla es una nube y no `🌫️` ni `🌁`** (24-12-2026): en Windows 11 los dos se dibujan como un cuadrado
// —el primero pálido y sin forma, el segundo una ciudad entre brumas—, y a 20 px no se sabe qué son. Con `☁️` se
// confunde con «cubierto», pero la palabra va al lado (`aria-label`, `title` y la línea de Día) y un día de niebla
// es un día gris. El test unitario impide que vuelvan.
const EMOJI_POR_ESTADO: Record<EstadoDelTiempo, string> = {
  despejado: '☀️', pocasNubes: '🌤️', nubesYClaros: '⛅', cubierto: '☁️', niebla: '☁️',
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

const MARCA_DE_HORA = /^(\d{4}-\d{2}-\d{2})T(\d{2}):00$/

/**
 * Las horas de la respuesta de Open-Meteo (`hourly=…`), **solo las de los primeros
 * `dias` días** (hoy y los tres siguientes): el servidor pide los dieciséis, que es lo
 * único que admite, y aquí se recorta para no llevar al navegador lo que no se va a
 * pintar.
 *
 * Con la misma desconfianza que `leerPrevision`: una respuesta con otra forma da lista
 * vacía y una hora a la que le falta algo (o con un código que no se sabe pintar) se
 * salta. **Faltar las horas nunca es un error**: el calendario se queda con el resumen
 * del día, que es lo que tenía.
 */
export function leerHoras(json: unknown, dias = DIAS_CON_HORAS): TiempoDeLaHora[] {
  const porHoras = (json as { hourly?: unknown } | null)?.hourly
  if (!porHoras || typeof porHoras !== 'object') return []
  const { time, weather_code, temperature_2m, precipitation_probability } = porHoras as Record<string, unknown>
  if (!Array.isArray(time) || !Array.isArray(weather_code) || !Array.isArray(temperature_2m)) return []

  const fechas: string[] = []
  const horas: TiempoDeLaHora[] = []
  time.forEach((marca: unknown, i: number) => {
    const partes = typeof marca === 'string' ? MARCA_DE_HORA.exec(marca) : null
    if (!partes) return
    const [, fecha, hh] = partes
    if (!fechas.includes(fecha)) {
      if (fechas.length >= dias) return
      fechas.push(fecha)
    }
    const hora = Number(hh)
    const codigo = weather_code[i]
    const temp = temperature_2m[i]
    const lluvia = Array.isArray(precipitation_probability) ? precipitation_probability[i] : null
    if (hora > 23 || !esNumero(codigo) || !esNumero(temp) || !estadoDelTiempo(codigo)) return
    horas.push({ fecha, hora, codigo, temp: Math.round(temp) || 0, lluvia: esNumero(lluvia) ? Math.round(lluvia) : null })
  })
  return horas
}

/** Las horas agrupadas por fecha, que es como las busca la vista Día: `horas['2026-12-23']`. */
export function tiempoPorHora(horas: TiempoDeLaHora[]): TiempoPorHora {
  const porFecha: TiempoPorHora = {}
  for (const h of horas) (porFecha[h.fecha] ??= []).push(h)
  for (const lista of Object.values(porFecha)) lista.sort((a, b) => a.hora - b.hora)
  return porFecha
}

/** Desde qué probabilidad **una hora** se da por lluviosa: más alta que la del día, porque se mira hora a hora. */
export const LLUVIA_POR_HORAS = 40

/** Las horas del día, no la madrugada: las de la tira del sheet del tiempo (`horasDeLaTira`). */
const HORAS_DE_DIA = { desde: 7, hasta: 22 }

/**
 * Las horas que se miran para **decir** cuándo llueve: de las 7:00 a las 23:00. Una hora más que
 * `HORAS_DE_DIA` (28-12-2026): la última fila del eje es la de las 22:00, y con la ventana de antes la
 * banda decía «16–23 h» y la línea del día «de 16 a 22 h» para la misma lluvia.
 */
const HORAS_CON_LLUVIA = { desde: 7, hasta: 23 }

/** El día entero: lo que mira la banda del eje, que solo dibuja las horas que pinta (ver `lluviaDelEje`). */
const DIA_ENTERO = { desde: 0, hasta: 24 }

/**
 * **Las horas de la tira del sheet del tiempo** (28-12-2026): las del día —de las 7 a las 21—, una vez
 * cada una y en orden. Es lo que se enseña hora a hora al tocar
 * el tiempo de un día en la semana del móvil o en Inicio, sin ir a la vista Día. Sin horas, `[]`.
 */
export function horasDeLaTira(horas: TiempoDeLaHora[] | undefined): TiempoDeLaHora[] {
  const vistas = new Set<number>()
  return (horas ?? [])
    .filter(h => h.hora >= HORAS_DE_DIA.desde && h.hora < HORAS_DE_DIA.hasta)
    .sort((a, b) => a.hora - b.hora)
    .filter(h => !vistas.has(h.hora) && vistas.add(h.hora))
}

/** Un tramo de horas seguidas con lluvia: `desde` es la primera hora y `hasta` la hora en que acaba. */
export interface TramoDeLluvia {
  desde: number
  hasta: number
}

/** Cuántos tramos se dicen uno a uno; con más, el día es de «lluvia intermitente». */
export const TRAMOS_QUE_SE_DICEN = 2

/**
 * **Cuándo llueve** ese día: los tramos de horas seguidas con lluvia probable
 * (`LLUVIA_POR_HORAS`), en orden, o `[]` si no hay ninguno. Solo cuentan las horas del
 * día —las 7:00 a las 23:00, `HORAS_CON_LLUVIA`—: que llueva de madrugada no cambia ningún plan.
 *
 * **Tramo a tramo** desde el 27-12-2026. Antes era una sola ventana de la primera hora
 * lluviosa a la última: si llovía de 8 a 9 y de 17 a 19 decía «de 8 a 19», y se comía
 * justo lo que se quería saber, que a mediodía no llueve. Con más de
 * `TRAMOS_QUE_SE_DICEN` tramos se habla de lluvia intermitente (`resumenDeLluvia`) y el
 * detalle hora a hora está en la vista Día.
 *
 * `ventana` son las horas que se miran: de 7 a 23 para decirlo en palabras, y el día entero para
 * la banda del eje (`lluviaDelEje`).
 */
export function tramosDeLluvia(horas: TiempoDeLaHora[] | undefined, ventana = HORAS_CON_LLUVIA): TramoDeLluvia[] {
  const lluviosas = [...new Set((horas ?? [])
    .filter(h => h.hora >= ventana.desde && h.hora < ventana.hasta
      && h.lluvia !== null && h.lluvia >= LLUVIA_POR_HORAS)
    .map(h => h.hora))]
    .sort((a, b) => a - b)
  const tramos: TramoDeLluvia[] = []
  for (const hora of lluviosas) {
    const ultimo = tramos[tramos.length - 1]
    if (ultimo && ultimo.hasta === hora) ultimo.hasta = hora + 1
    else tramos.push({ desde: hora, hasta: hora + 1 })
  }
  return tramos
}

/**
 * Lo que se dice de la lluvia de un día con horas: nada, sus tramos (uno o dos) o que es
 * intermitente. Y **la probabilidad más alta de esas horas**, para decir «hasta 57 %» sin
 * atribuirle a un tramo la del día entero.
 */
export type ResumenDeLluvia =
  | { tipo: 'tramos'; tramos: TramoDeLluvia[]; maxima: number }
  | { tipo: 'intermitente'; tramos: TramoDeLluvia[]; maxima: number }

export function resumenDeLluvia(horas: TiempoDeLaHora[] | undefined): ResumenDeLluvia | null {
  const tramos = tramosDeLluvia(horas)
  if (tramos.length === 0) return null
  const maxima = Math.max(...(horas ?? [])
    .filter(h => tramos.some(t => h.hora >= t.desde && h.hora < t.hasta))
    .map(h => h.lluvia ?? 0))
  return { tipo: tramos.length > TRAMOS_QUE_SE_DICEN ? 'intermitente' : 'tramos', tramos, maxima }
}

/** Lo que `cuandoLlueve` necesita del diccionario (`calendario.tiempo`). */
export interface TextosDeLosTramos {
  tramo: (desde: number, hasta: number) => string
  tramoCorto: (desde: number, hasta: number) => string
  dosTramos: (desde: number, hasta: number, desde2: number, hasta2: number) => string
  dosTramosCortos: (desde: number, hasta: number, desde2: number, hasta2: number) => string
  intermitente: string
}

/**
 * Cuándo llueve, en palabras: «de 16 a 19 h», «de 8 a 9 y de 17 a 19 h», o «intermitente»
 * con más de `TRAMOS_QUE_SE_DICEN`. `corto` para donde no cabe la frase: «8–9 · 17–19 h».
 * Aquí y no en el diccionario porque elige la frase según cuántos tramos hay: el
 * diccionario solo recibe números.
 */
export function cuandoLlueve(resumen: ResumenDeLluvia | null, t: TextosDeLosTramos, corto = false): string | null {
  if (!resumen) return null
  if (resumen.tipo === 'intermitente') return t.intermitente
  const [a, b] = resumen.tramos
  if (!b) return corto ? t.tramoCorto(a.desde, a.hasta) : t.tramo(a.desde, a.hasta)
  return corto
    ? t.dosTramosCortos(a.desde, a.hasta, b.desde, b.hasta)
    : t.dosTramos(a.desde, a.hasta, b.desde, b.hasta)
}

/** Un tramo de lluvia del eje de horas, con su porcentaje si es el mismo en todas sus horas. */
export interface TramoDelEje extends TramoDeLluvia {
  /** El porcentaje de todas las horas del tramo, o `null` si sube o baja dentro de él. */
  porcentaje: number | null
}

/** Lo que el eje de Día y Semana dice de la lluvia de un día: sus bandas y los porcentajes sueltos. */
export interface LluviaDelEje {
  tramos: TramoDelEje[]
  /** Las horas que llevan su porcentaje en la esquina: solo donde el porcentaje cambia. */
  etiquetas: { hora: number; lluvia: number }[]
}

/**
 * **Un porcentaje por cambio, no por hora** (27-12-2026). La banda de 16 a 19 decía «57 %»
 * tres veces, una por hora, cuando las tres tenían el mismo. Ahora:
 *
 * - un tramo con el mismo porcentaje en todas sus horas lo lleva **una vez, en el rótulo
 *   de la banda** («16–19 h · 57 %») y sus horas no llevan número;
 * - un tramo en que sube o baja lleva el porcentaje **en la primera hora y en cada hora en
 *   que cambia**: se ve cuándo empeora o mejora sin repetir lo que sigue igual;
 * - fuera de los tramos, la misma regla de siempre (desde `LLUVIA_QUE_SE_DICE`), y una hora
 *   que repite el porcentaje de la anterior tampoco lo vuelve a decir.
 *
 * Los umbrales no cambian, y el detalle hora a hora, con todos los valores, sigue en «Por horas».
 *
 * **Las bandas miran el día entero, no las 7–23 h del resumen** (28-12-2026). Con la ventana del
 * resumen, que entonces acababa a las 22:00, la de un día que llovía de 16 a 23 se cortaba ahí
 * («16–22 h») y justo debajo la fila de las 22:00 decía «88 %» en negrita: el eje enseña esa hora,
 * así que la banda también. Las palabras miran de 7 a 23 (`tramosDeLluvia` sin ventana), que es
 * hasta donde llega el eje de un día normal: dicen lo mismo que la banda salvo si llueve de
 * madrugada o pasadas las 23, que solo se ve en el eje cuando hay algo apuntado a esas horas.
 */
export function lluviaDelEje(horas: TiempoDeLaHora[] | undefined): LluviaDelEje {
  const porHora = new Map<number, number | null>()
  for (const h of horas ?? []) porHora.set(h.hora, h.lluvia)
  const tramos: TramoDelEje[] = tramosDeLluvia(horas, DIA_ENTERO).map(tramo => {
    const valores: (number | null | undefined)[] = []
    for (let h = tramo.desde; h < tramo.hasta; h++) valores.push(porHora.get(h))
    const primero = valores[0]
    return { ...tramo, porcentaje: primero != null && valores.every(v => v === primero) ? primero : null }
  })
  const etiquetas: LluviaDelEje['etiquetas'] = []
  for (const hora of [...porHora.keys()].sort((a, b) => a - b)) {
    const lluvia = porHora.get(hora)
    if (lluvia == null || lluvia < LLUVIA_QUE_SE_DICE) continue
    const tramo = tramos.find(t => hora >= t.desde && hora < t.hasta)
    if (tramo && tramo.porcentaje !== null) continue
    const empiezaTramo = tramo?.desde === hora
    if (!empiezaTramo && porHora.get(hora - 1) === lluvia) continue
    etiquetas.push({ hora, lluvia })
  }
  return { tramos, etiquetas }
}

/**
 * **Una previsión de ejemplo para el modo demo** (27-12-2026): la demo siempre da la misma
 * lluvia, de 16 a 19, y hay casos —dos tramos, porcentajes que cambian, un día sin horas—
 * que solo se ven con otra. Si `localStorage` tiene esta clave con `{ dias, horas }`, el
 * modo demo la usa en vez de la suya. Solo la lee `tiempo-cliente.ts` y **solo en modo
 * demo**: con credenciales, el tiempo sale siempre de `/api/tiempo`.
 */
export const CLAVE_TIEMPO_DE_EJEMPLO = 'farpi_tiempo_de_ejemplo'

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

/**
 * Las veinticuatro horas de un día de demo, **coherentes con el día**: la temperatura
 * sube de la mínima (a las 3) a la máxima (a las 15) y baja otra vez, y si el día es de
 * lluvia, llueve de 16 a 19 con la probabilidad del día y el resto del día está cubierto.
 * Así un test calcula lo que debe ver sin repetir la cuenta, y la demo enseña los dos
 * casos (con y sin lluvia).
 */
export function horasDeDemo(dia: TiempoDelDia): TiempoDeLaHora[] {
  const n = Number(dia.fecha.replaceAll('-', ''))
  const tope = dia.lluvia ?? 0
  const llueve = tope >= LLUVIA_POR_HORAS
  return Array.from({ length: 24 }, (_, hora) => {
    const subida = (Math.cos(((hora - 15) / 12) * Math.PI) + 1) / 2
    const enLaLluvia = llueve && hora >= 16 && hora <= 18
    return {
      fecha: dia.fecha,
      hora,
      codigo: llueve && !enLaLluvia ? 3 : dia.codigo,
      temp: Math.round(dia.min + (dia.max - dia.min) * subida),
      // Como en Open-Meteo, la del día es la de su hora más lluviosa: ninguna la pasa.
      lluvia: enLaLluvia || (!llueve && hora === 15) ? tope : Math.min(tope, (n + hora) % 15),
    }
  })
}

/** Las horas de demo de los primeros días de una previsión de demo. */
export function horasDeDemoDe(dias: TiempoDelDia[]): TiempoDeLaHora[] {
  return dias.slice(0, DIAS_CON_HORAS).flatMap(horasDeDemo)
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
