import { addDays, addWeeks, compareAsc, eachDayOfInterval, endOfWeek, format, isSameDay, parseISO, type Locale } from 'date-fns'
import { assigneeKeyOf } from './assignees'
import { extractDate, getLocalDateString } from './date-utils'
import { eventCoversDay, isPlan } from './events'
import { capitalize } from './text'
import { calendario as es } from './i18n/es/calendario'
import { localeDeFechas } from './i18n/fechas'
import type { Diccionario } from './i18n'
import type { Event, Task } from '@/types'

const DIAS_POR_DELANTE = 45

/**
 * Cómo se agrupa lo que viene después del día que se está mirando.
 *
 * Cerca se piensa en días, un poco más lejos en semanas y lejos en meses, que
 * es como se habla en casa: "mañana", "esta semana", "la que viene", "en
 * septiembre". Sin tramos, la lista de la agenda era plana de aquí a 45 días y
 * el jueves que viene se leía igual que un cumpleaños de octubre.
 *
 * Los tramos van respecto al **día elegido** y no respecto a hoy, porque el
 * panel entero arranca ahí: mirando el 17 de septiembre, "esta semana" es la
 * suya.
 *
 * La excepción es **"Mañana"**, que sí mira el calendario de verdad y por eso
 * solo sale cuando la agenda arranca hoy. Es la pregunta que más se hace después
 * de "¿qué hay hoy?", y metida dentro de "Esta semana" se leía igual que el
 * sábado. Atado a hoy, además, nunca desordena los rótulos: "Mañana" siempre cae
 * justo detrás del día elegido y delante del resto de la semana.
 *
 * `hoy` es un parámetro y no un `new Date()` de dentro para que se pueda probar
 * sin depender del día en que se corran los tests.
 *
 * `t` y `locale` son el idioma de la pantalla; sin ellos, castellano.
 */
export function tramoDeAgenda(
  day: Date,
  desde: Date,
  hoy: Date = new Date(),
  t: Diccionario['calendario'] = es,
  locale: Locale = localeDeFechas('es'),
): string {
  // El primer día de la lista es su propio tramo. Desde que la agenda es una
  // lista continua (25-08-2026) el día elegido no tiene tarjeta aparte, así que
  // es su rótulo quien lo separa de lo que viene detrás: "Hoy" cuando lo es, y
  // su fecha cuando se está mirando otro día.
  if (isSameDay(day, desde)) {
    return isSameDay(desde, hoy)
      ? t.tramos.hoy
      : capitalize(format(desde, t.formatos.dia, { locale }))
  }
  if (isSameDay(desde, hoy) && isSameDay(day, addDays(hoy, 1))) return t.tramos.manana
  if (day <= endOfWeek(desde, { weekStartsOn: 1 })) return t.tramos.estaSemana
  if (day <= endOfWeek(addWeeks(desde, 1), { weekStartsOn: 1 })) return t.tramos.laSemanaQueViene
  // El año solo cuando no es el del día elegido. En 45 días eso solo pasa al
  // cruzar de diciembre a enero, y ahí "Enero" a secas se leería como el enero
  // que ya pasó.
  const mismoAno = day.getFullYear() === desde.getFullYear()
  return capitalize(format(day, mismoAno ? t.tramos.mes : t.tramos.mesYAno, { locale }))
}

/**
 * Un día de la agenda: lo que hay ese día, ya filtrado y ordenado.
 *
 * Es la unidad que pinta la lista en los dos ejes, y por eso está aquí y no
 * dentro del componente: agrupar por persona no rehace las filas, solo cambia
 * quién es el rótulo de arriba.
 */
export interface DiaDeAgenda<E, T> {
  day: Date
  events: E[]
  tasks: T[]
}

/**
 * Días con planes o tareas pendientes, desde el día visible hasta 45 días
 * después, ambos incluidos. El tramo se compara por fechas locales para
 * incluir cualquier hora del último día.
 */
export function diasConAgenda(desde: Date, hoy: Date, eventos: Event[], pendientes: Task[]): DiaDeAgenda<Event, Task>[] {
  const hasta = addDays(desde, DIAS_POR_DELANTE)
  const primeraFecha = getLocalDateString(desde)
  const ultimaFecha = getLocalDateString(hasta)
  const hoyStr = getLocalDateString(hoy)

  const planes = eventos
    .filter(evento => isPlan(evento) &&
      extractDate(evento.start_at) <= ultimaFecha &&
      extractDate(evento.end_at ?? evento.start_at) >= primeraFecha)
    .sort((a, b) => {
      if (a.all_day !== b.all_day) return a.all_day ? -1 : 1
      return compareAsc(parseISO(a.start_at), parseISO(b.start_at))
    })

  return eachDayOfInterval({ start: desde, end: hasta })
    .map(day => {
      const fecha = getLocalDateString(day)
      return {
        day,
        events: planes.filter(evento => eventCoversDay(evento, fecha)),
        // Las tareas atrasadas se enseñan en hoy; las demás, cuando vencen.
        tasks: pendientes.filter(tarea => tarea.due_date && (
          tarea.due_date < hoyStr ? fecha === hoyStr : tarea.due_date === fecha
        )),
      }
    })
    .filter(dia => dia.events.length > 0 || dia.tasks.length > 0)
}

/** Lo de una persona en los próximos días, en el mismo formato que la lista. */
export interface GrupoDePersona<P, E, T> {
  persona: P
  dias: DiaDeAgenda<E, T>[]
}

/**
 * Reparte los días de la agenda entre las personas de la casa.
 *
 * El **segundo eje de la agenda** (27-08-2026). La lista contesta "¿qué hay el
 * jueves?" y le faltaba la otra mitad de la pregunta de una casa con varios:
 * "¿y qué lleva cada uno?". Para eso no hace falta otra pantalla ni partir nada
 * en columnas —eso se descartó, no cabe en un móvil—: basta con cambiar de sitio
 * el rótulo. Arriba la persona, y debajo sus días tal cual se pintan ahora.
 *
 * Reglas:
 *
 * - **El orden de las personas es el de siempre** (`buildAssignees`): familia,
 *   adultos, hijos. La agenda no inventa un orden propio.
 * - **Quien no tiene nada no sale.** Es la misma regla que ya cumple un día
 *   vacío en la lista: en una lista continua, un hueco es ruido. Y evita que una
 *   familia de cinco enseñe tres rótulos con nada debajo.
 * - Un evento de varios días **sigue saliendo en cada día que ocupa**, igual que
 *   en el eje de días. Es repetición, sí, pero la misma que la lista ya tiene:
 *   cambiar eso aquí y no allí sería que la misma fila se cuente de dos maneras
 *   según el rótulo que tenga encima.
 *
 * Es genérica en el tipo de persona, evento y tarea para poder probarla sin
 * construir un `Event` entero: lo único que mira es a quién pertenece cada cosa,
 * que es lo que dice `assigneeKeyOf`.
 */
export function agruparPorPersona<
  P extends { key: string },
  E extends { child_id: string | null; member_id: string | null },
  T extends { child_id: string | null; member_id: string | null },
>(dias: DiaDeAgenda<E, T>[], personas: P[]): GrupoDePersona<P, E, T>[] {
  return personas
    .map(persona => ({
      persona,
      dias: dias
        .map(dia => ({
          day: dia.day,
          events: dia.events.filter(e => assigneeKeyOf(e) === persona.key),
          tasks: dia.tasks.filter(t => assigneeKeyOf(t) === persona.key),
        }))
        .filter(dia => dia.events.length > 0 || dia.tasks.length > 0),
    }))
    .filter(grupo => grupo.dias.length > 0)
}

/**
 * Lo mismo para el bloque "Vacaciones y descansos": **una fila por persona y no
 * una por ausencia** (12-09-2026).
 *
 * El bloque listaba cada ausencia con su nombre delante, por orden de fecha, y
 * en un mes con turnos eso son siete filas donde "Carlos" sale tres veces y
 * "Abuela" dos. El nombre es lo que más ancho ocupa de la fila y es justo lo que
 * se repetía. Dicho una vez por persona, las mismas siete ausencias caben en
 * tres filas y la pregunta del bloque —"¿con quién puedo contar?"— se contesta
 * de un vistazo en vez de leyendo una lista cronológica.
 *
 * Cada ausencia **sigue siendo suya y sigue siendo pulsable**: agrupar cambia el
 * rótulo de sitio, no fusiona eventos. Es la misma idea que el segundo eje de la
 * agenda, y por eso vive aquí al lado y reutiliza `assigneeKeyOf`.
 *
 * El orden de las personas es el de siempre (`buildAssignees`): familia,
 * adultos, hijos. Dentro de cada una, el que traiga la lista — que es por fecha,
 * como lo deja `selectVisibleAbsences`.
 */
export function agruparAusenciasPorPersona<
  P extends { key: string },
  A extends { child_id: string | null; member_id: string | null },
>(ausencias: A[], personas: P[]): { persona: P; ausencias: A[] }[] {
  return personas
    .map(persona => ({
      persona,
      ausencias: ausencias.filter(a => assigneeKeyOf(a) === persona.key),
    }))
    .filter(grupo => grupo.ausencias.length > 0)
}
