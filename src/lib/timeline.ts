import { extractDate, extractMinutes } from './date-utils'
import { eventCoversDay, isPlan } from './events'
import { DURACION_SIN_HORA_FIN, HORAS_MINIMAS_AGENDA } from './constants'
import { tramosDeLluvia, type TiempoDeLaHora, type TramoDeLluvia } from './tiempo'
import type { Event } from '@/types'

/**
 * Colocación de los eventos de un día sobre un eje de horas: dónde empieza cada
 * uno, cuánto ocupa y cómo se reparten los que caen a la vez.
 *
 * Vive aparte de `events.ts` porque responde a otra pregunta. Allí se decide
 * **qué días** ocupa un evento; aquí, **dónde** cae dentro de un día. Es todo
 * aritmética sin React, así que se prueba en `e2e/unit/timeline.spec.ts`.
 */

export const MINUTOS_DIA = 24 * 60

export interface BloqueDia {
  event: Event
  /** Minuto del día en que empieza el bloque, ya recortado a este día. */
  inicio: number
  /** Minuto del día en que acaba. Siempre mayor que `inicio`. */
  fin: number
  /** Columna que ocupa dentro de su grupo de solapados, empezando en 0. */
  columna: number
  /** Cuántas columnas tiene su grupo. Con 1, el bloque va a todo el ancho. */
  columnas: number
}

/**
 * Separa los eventos de un día en los que tienen hora y los que no.
 *
 * Las vacaciones, los descansos y los festivos se quedan fuera de las dos
 * listas: no son planes del día, y su sitio es la franja de la rejilla. Es la
 * misma regla que aplica la lista de la agenda —`isPlan`—, y está explicada en
 * "Decisiones de producto".
 */
export function partirEventosDelDia(events: Event[], dia: string): { todoElDia: Event[]; conHora: Event[] } {
  const delDia = events.filter(e => isPlan(e) && eventCoversDay(e, dia))
  return {
    todoElDia: delDia.filter(e => e.all_day),
    conHora: delDia.filter(e => !e.all_day),
  }
}

/**
 * Tramo que ocupa un evento dentro de un día concreto, en minutos.
 *
 * Un evento puede empezar el día antes o acabar el siguiente —no solo las
 * vacaciones: una guardia de noche también—, así que lo que sale del día se
 * recorta a sus bordes en vez de desbordar el eje.
 */
export function tramoDelEvento(event: Event, dia: string): { inicio: number; fin: number } {
  const empiezaAntes = extractDate(event.start_at) < dia
  const inicio = empiezaAntes ? 0 : (extractMinutes(event.start_at) ?? 0)

  let fin: number
  if (!event.end_at) {
    fin = inicio + DURACION_SIN_HORA_FIN
  } else if (extractDate(event.end_at) > dia) {
    fin = MINUTOS_DIA
  } else {
    fin = extractMinutes(event.end_at) ?? inicio + DURACION_SIN_HORA_FIN
  }

  // Una hora de fin igual o anterior a la de inicio no debería llegar aquí —el
  // validador la rechaza— pero un dato viejo o traído de fuera sí puede, y un
  // bloque de alto cero o negativo no se ve o se dibuja al revés.
  if (fin <= inicio) fin = inicio + DURACION_SIN_HORA_FIN

  return { inicio: Math.max(inicio, 0), fin: Math.min(fin, MINUTOS_DIA) }
}

/**
 * Reparte en columnas los eventos que se pisan, como hace cualquier calendario:
 * dos citas a la misma hora se ponen media caja cada una en vez de una encima
 * de la otra.
 *
 * Se agrupan en racimos —tramos seguidos donde cada evento toca al anterior— y
 * el ancho se decide por racimo, no por todo el día: dos citas solapadas por la
 * mañana no tienen por qué estrechar la de la tarde.
 *
 * `minutosMinimos` es lo que **ocupa en pantalla** una cita muy corta: en el móvil
 * ningún bloque baja de 44 px (media hora del eje), así que una de quince minutos
 * se dibuja como de treinta y, si otra empieza justo al acabar, la taparía y se
 * llevaría sus toques. Con él, las dos se reparten el ancho como cualquier pareja
 * que se pisa. Solo cuenta para repartir: el bloque conserva su inicio y su fin.
 */
export function repartirSolapados(events: Event[], dia: string, minutosMinimos = 0): BloqueDia[] {
  const tramos = events
    .map(event => ({ event, ...tramoDelEvento(event, dia) }))
    .sort((a, b) => a.inicio - b.inicio || a.fin - b.fin)
  // Hasta dónde llega lo que se dibuja, que puede ser más que la cita.
  const ocupaHasta = (t: { inicio: number; fin: number }) => Math.max(t.fin, t.inicio + minutosMinimos)

  const bloques: BloqueDia[] = []
  let racimo: BloqueDia[] = []
  let finDelRacimo = -1

  function cerrarRacimo() {
    const columnas = racimo.reduce((max, b) => Math.max(max, b.columna + 1), 0)
    racimo.forEach(b => { b.columnas = columnas })
    racimo = []
  }

  for (const tramo of tramos) {
    // Empieza cuando ya ha acabado todo lo anterior: racimo nuevo.
    if (tramo.inicio >= finDelRacimo && racimo.length > 0) cerrarRacimo()

    // Primera columna que haya quedado libre a esa hora; si no hay, una nueva.
    const ocupadas = new Set(racimo.filter(b => ocupaHasta(b) > tramo.inicio).map(b => b.columna))
    let columna = 0
    while (ocupadas.has(columna)) columna++

    const bloque: BloqueDia = { ...tramo, columna, columnas: 1 }
    racimo.push(bloque)
    bloques.push(bloque)
    finDelRacimo = Math.max(finDelRacimo, ocupaHasta(tramo))
  }
  cerrarRacimo()

  return bloques
}

/**
 * Qué horas pinta el eje, en horas enteras. Se ciñe a lo que hay ese día con
 * una hora de margen arriba y abajo: un día de dos citas no tiene por qué
 * enseñar la madrugada entera.
 *
 * `ahora` entra en la cuenta cuando se mira el día de hoy, para que la línea de
 * la hora actual no quede fuera del tramo dibujado.
 */
export function rangoHorario(bloques: { inicio: number; fin: number }[], ahora?: number): { desde: number; hasta: number } {
  const minutos = bloques.flatMap(b => [b.inicio, b.fin])
  if (ahora !== undefined) minutos.push(ahora)

  // Sin nada que enseñar, una jornada de andar por casa. No se llega a pintar
  // —sin eventos la vista enseña su estado vacío— pero deja la función total.
  if (minutos.length === 0) return { desde: 8, hasta: 8 + HORAS_MINIMAS_AGENDA }

  let desde = Math.max(Math.floor(Math.min(...minutos) / 60) - 1, 0)
  let hasta = Math.min(Math.ceil(Math.max(...minutos) / 60) + 1, 24)

  // El suelo de horas se gana primero hacia abajo, que es donde suele haber
  // sitio: estirar hacia la noche enseña horas en las que no pasa nada.
  while (hasta - desde < HORAS_MINIMAS_AGENDA && (desde > 0 || hasta < 24)) {
    if (desde > 0) desde--
    else hasta++
  }

  return { desde, hasta }
}

/**
 * Cuántas columnas de día se ven **enteras** en el ancho que deja el canal de las horas, y cuánto
 * tiene que medir cada una para llenarlo justo. Con un ancho fijo de 110 px, a 390 px se veían tres
 * columnas y un pico de la cuarta, y al deslizar la primera quedaba a medias bajo el canal: repartir
 * el ancho entre las que caben deja el borde de cada día en su sitio, y el eje se ajusta a ellos.
 *
 * `ancho` es `null` cuando caben todas: entonces se reparten el sitio (`1fr`) y no hay nada que
 * deslizar. También sin medir todavía (ancho de cero o menos, en el servidor): ahí manda el CSS.
 */
export function columnasALaVista(anchoUtil: number, dias: number, minimo: number): { cuantas: number; ancho: number | null } {
  if (anchoUtil <= 0 || dias <= 0) return { cuantas: dias, ancho: null }
  const caben = Math.max(1, Math.floor(anchoUtil / minimo))
  if (caben >= dias) return { cuantas: dias, ancho: null }
  return { cuantas: caben, ancho: anchoUtil / caben }
}

/**
 * La primera columna que se ve, por lo desplazado que está el eje. Redondea porque el desplazamiento
 * se ajusta a una columna (`scroll-snap`), pero a medio gesto cae entre dos; y nunca pasa de la que
 * deja ver las últimas, que es hasta donde llega el eje.
 */
export function primeraALaVista(desplazado: number, anchoColumna: number, dias: number, cuantas: number): number {
  if (anchoColumna <= 0) return 0
  return Math.max(0, Math.min(dias - cuantas, Math.round(desplazado / anchoColumna)))
}

/**
 * **El tramo de lluvia que pisa un plan con hora**, o `null` (27-12-2026). Es lo que dice
 * «Posible lluvia» junto al plan en la agenda y «La reunión de las 18:30 coincide con esa
 * franja» en el tiempo de hoy.
 *
 * **Solo con las horas del día** (`horas`): sin ellas no se dice nada, aunque el día tenga
 * un 80 % —la probabilidad del día no dice a qué hora llueve, y atribuírsela a un plan
 * concreto sería inventarlo—. Un plan de todo el día tampoco: no tiene hora con la que
 * coincidir. Coincide si se solapan aunque sea un minuto: el plan, de su inicio a su fin
 * (`tramoDelEvento`, que ya recorta al día y da una hora a lo que no tiene fin), y el
 * tramo, de su primera hora a la hora en que acaba.
 */
export function tramoDeLluviaDelPlan(
  event: Event,
  dia: string,
  horas: TiempoDeLaHora[] | undefined,
): TramoDeLluvia | null {
  if (event.all_day || !horas || horas.length === 0 || !eventCoversDay(event, dia)) return null
  const { inicio, fin } = tramoDelEvento(event, dia)
  return tramosDeLluvia(horas).find(t => inicio < t.hasta * 60 && fin > t.desde * 60) ?? null
}

/**
 * **Qué se dice de la lluvia junto a un plan** (27-12-2026), en la agenda. Dos casos, y en ninguno el
 * porcentaje del día entero, que no es de ese plan:
 *
 * - `a-la-hora`: el plan **empieza con la lluvia ya en marcha**. Se dice la probabilidad de la hora en que
 *   empieza: «Posible lluvia · 57 % a las 18:30».
 * - `franja`: la lluvia **empieza después** de que empiece el plan. Se dice el trozo del plan que cae en ella
 *   («de 17 a 18 h»), recortado a lo que dura el plan, y la probabilidad más alta de esas horas. Si cae en dos
 *   tramos (un plan largo en un día de lluvia que va y viene), se dicen los dos, como en el resumen del día.
 *
 * `null` cuando no coincide con ningún tramo, que es lo que ya decía `tramoDeLluviaDelPlan`: sin horas, un
 * plan de todo el día o uno fuera de la lluvia no dicen nada.
 */
export type LluviaDelPlan =
  | { tipo: 'a-la-hora'; lluvia: number }
  | { tipo: 'franja'; tramos: TramoDeLluvia[]; maxima: number }

export function lluviaDelPlan(
  event: Event,
  dia: string,
  horas: TiempoDeLaHora[] | undefined,
): LluviaDelPlan | null {
  if (!tramoDeLluviaDelPlan(event, dia, horas)) return null
  const { inicio, fin } = tramoDelEvento(event, dia)
  const porHora = new Map((horas ?? []).map(h => [h.hora, h.lluvia]))
  const tramos = tramosDeLluvia(horas).filter(t => inicio < t.hasta * 60 && fin > t.desde * 60)
  const horaDeInicio = Math.floor(inicio / 60)
  const empiezaEnLaLluvia = tramos[0].desde * 60 <= inicio
  if (empiezaEnLaLluvia) {
    const lluvia = porHora.get(horaDeInicio)
    if (lluvia != null) return { tipo: 'a-la-hora', lluvia }
  }
  // El trozo de cada tramo que cae dentro del plan: desde que empieza la lluvia (o el plan) hasta que acaba
  // la lluvia o el plan, lo primero. Un plan que acaba a las 18:20 llega a la hora de las 18.
  const recortados = tramos.map(t => ({
    desde: Math.max(t.desde, horaDeInicio),
    hasta: Math.min(t.hasta, Math.ceil(fin / 60)),
  }))
  const maxima = Math.max(...recortados.flatMap(t =>
    Array.from({ length: t.hasta - t.desde }, (_, i) => porHora.get(t.desde + i) ?? 0)))
  return { tipo: 'franja', tramos: recortados, maxima }
}

/** Los planes con hora de ese día que coinciden con un tramo de lluvia, en orden de inicio, con su tramo. */
export function planesConLluvia(
  events: Event[],
  dia: string,
  horas: TiempoDeLaHora[] | undefined,
): { event: Event; tramo: TramoDeLluvia }[] {
  return partirEventosDelDia(events, dia).conHora
    .map(event => ({ event, tramo: tramoDeLluviaDelPlan(event, dia, horas) }))
    .filter((p): p is { event: Event; tramo: TramoDeLluvia } => p.tramo !== null)
    .sort((a, b) => tramoDelEvento(a.event, dia).inicio - tramoDelEvento(b.event, dia).inicio)
}
