import { addDays, addWeeks, compareAsc, eachDayOfInterval, endOfWeek, format, isSameDay, parseISO, startOfDay, type Locale } from 'date-fns'
import { assigneeKeyOf } from './assignees'
import { extractDate, getLocalDateString } from './date-utils'
import { eventCoversDay, isAbsence, isPlan } from './events'
import { ordenDeAusencias } from './ausencias'
import { capitalize } from './text'
import { calendario as es } from './i18n/es/calendario'
import { localeDeFechas } from './i18n/fechas'
import type { Diccionario } from './i18n'
import type { Event, Task } from '@/types'

const DIAS_POR_DELANTE = 45

/**
 * Cómo se agrupa lo que viene después del día que se está mirando.
 *
 * Cerca se piensa en días, luego en semanas y lejos en meses ("mañana", "esta
 * semana", "la que viene", "en septiembre").
 *
 * Los tramos van respecto al **día elegido** y no respecto a hoy, porque el
 * panel arranca ahí. La excepción es **"Mañana"**, que mira el calendario de
 * verdad y solo sale cuando la agenda arranca hoy: así siempre cae justo detrás
 * del día elegido y no desordena los rótulos.
 *
 * `hoy` es un parámetro para poder probarla; `t` y `locale` son el idioma de la
 * pantalla (por defecto, castellano).
 */
export function tramoDeAgenda(
  day: Date,
  desde: Date,
  hoy: Date = new Date(),
  t: Diccionario['calendario'] = es,
  locale: Locale = localeDeFechas('es'),
): string {
  // El primer día de la lista es su propio tramo: "Hoy" cuando lo es, y su fecha
  // cuando se mira otro día.
  if (isSameDay(day, desde)) {
    return isSameDay(desde, hoy)
      ? t.tramos.hoy
      : capitalize(format(desde, t.formatos.dia, { locale }))
  }
  if (isSameDay(desde, hoy) && isSameDay(day, addDays(hoy, 1))) return t.tramos.manana
  if (day <= endOfWeek(desde, { weekStartsOn: 1 })) return t.tramos.estaSemana
  if (day <= endOfWeek(addWeeks(desde, 1), { weekStartsOn: 1 })) return t.tramos.laSemanaQueViene
  // El año solo cuando no es el del día elegido (al cruzar a enero, "Enero" a
  // secas se leería como el que ya pasó).
  const mismoAno = day.getFullYear() === desde.getFullYear()
  return capitalize(format(day, mismoAno ? t.tramos.mes : t.tramos.mesYAno, { locale }))
}

/**
 * Un día de la agenda: lo que hay ese día, ya filtrado y ordenado.
 *
 * Es la unidad que pinta la lista en los dos ejes: agrupar por persona no rehace
 * las filas, solo cambia el rótulo de arriba.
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

/**
 * Adónde va la agenda **al entrar en ella** con un día elegido (27-12-2026). La página conservaba el
 * desplazamiento de la vista anterior: en Semana el eje baja hasta la hora actual, y al pasar a Agenda la
 * lista aparecía empezada varios días más tarde.
 *
 * - **`arriba`**: el día elegido es hoy, o cae fuera de lo que pinta la lista (antes de su ancla, que es hoy
 *   en el mes de hoy, o después de sus 45 días). Se ve la cabecera, el buscador y el primer tramo.
 * - **`dia`**: el día tiene su fila, y esa fila va al principio de la pantalla.
 * - **`vacio`**: el día no tiene nada. La lista pinta en su sitio una fila que lo dice (`conDiaVacio`), y
 *   debajo sigue lo siguiente que haya.
 *
 * El ancla de la lista **no se mueve** (ver `desdeAgenda` en `CalendarView`): solo dónde se mira.
 */
export type DestinoEnLaAgenda =
  | { tipo: 'arriba' }
  | { tipo: 'dia' | 'vacio'; dia: Date }

export function destinoEnLaAgenda(elegido: Date, desde: Date, hoy: Date, dias: { day: Date }[]): DestinoEnLaAgenda {
  const fecha = getLocalDateString(elegido)
  if (fecha === getLocalDateString(hoy)) return { tipo: 'arriba' }
  if (fecha < getLocalDateString(desde) || fecha > getLocalDateString(addDays(desde, DIAS_POR_DELANTE))) return { tipo: 'arriba' }
  const dia = startOfDay(elegido)
  return dias.some(d => getLocalDateString(d.day) === fecha) ? { tipo: 'dia', dia } : { tipo: 'vacio', dia }
}

/** Los días de la lista con uno vacío metido en su sitio, por orden de fecha: la fila que dice «no hay nada». */
export function conDiaVacio<E, T>(dias: DiaDeAgenda<E, T>[], dia: Date): DiaDeAgenda<E, T>[] {
  const fecha = getLocalDateString(dia)
  if (dias.some(d => getLocalDateString(d.day) === fecha)) return dias
  const despues = dias.findIndex(d => getLocalDateString(d.day) > fecha)
  const vacio = { day: startOfDay(dia), events: [], tasks: [] }
  return despues === -1 ? [...dias, vacio] : [...dias.slice(0, despues), vacio, ...dias.slice(despues)]
}

/**
 * Las ausencias que pisan los días de la agenda, **cada una una vez** y en orden de fecha (27-12-2026): el
 * bloque «Vacaciones y descansos» de encima de la lista. Una ausencia no es un plan de cada día que dura —repetida en cada
 * fila, siete días de vacaciones eran siete líneas iguales—, así que va aparte, con su periodo entero.
 */
export function ausenciasDeLaAgenda(desde: Date, eventos: Event[]): Event[] {
  const primeraFecha = getLocalDateString(desde)
  const ultimaFecha = getLocalDateString(addDays(desde, DIAS_POR_DELANTE))
  return eventos
    .filter(evento => isAbsence(evento) &&
      extractDate(evento.start_at) <= ultimaFecha &&
      extractDate(evento.end_at ?? evento.start_at) >= primeraFecha)
    .sort(ordenDeAusencias)
}

/** Lo de una persona en los próximos días, en el mismo formato que la lista. */
export interface GrupoDePersona<P, E, T> {
  persona: P
  dias: DiaDeAgenda<E, T>[]
}

/**
 * Reparte los días de la agenda entre las personas de la casa (el segundo eje de
 * la agenda): arriba la persona y debajo sus días tal cual se pintan.
 *
 * - **El orden de las personas es el de siempre** (`buildAssignees`).
 * - **Quien no tiene nada no sale**, como un día vacío en la lista.
 * - Un evento de varios días **sigue saliendo en cada día que ocupa**, igual que
 *   en el eje de días.
 *
 * Es genérica para poder probarla sin construir un `Event` entero: solo mira a
 * quién pertenece cada cosa (`assigneeKeyOf`).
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
 * una por ausencia**, para que el nombre no se repita. Cada ausencia sigue
 * siendo suya y pulsable: se mueve el rótulo, no se fusionan eventos.
 *
 * Orden de personas como siempre (`buildAssignees`); dentro de cada una, el que
 * traiga la lista (por fecha, como la deja `selectVisibleAbsences`).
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
