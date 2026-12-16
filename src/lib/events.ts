import { endOfWeek } from 'date-fns'
import { extractDate, extractTime } from './date-utils'
import { ANTELACIONES_DE_AVISO, DURACION_SIN_HORA_FIN } from './constants'
import type { Event, EventDraft, EventKind, FamilyMember } from '@/types'

/**
 * Si un evento cubre un día (un evento puede ocupar un rango). Se trabaja con
 * fechas yyyy-MM-dd y no con `Date`: comparar cadenas evita los líos de zona horaria.
 */
export function eventCoversDay(event: Event, day: Date | string): boolean {
  const dia = typeof day === 'string' ? day.slice(0, 10) : localDay(day)
  const inicio = extractDate(event.start_at)
  const fin = event.end_at ? extractDate(event.end_at) : inicio
  return dia >= inicio && dia <= fin
}

/** El borrador que reconstruye un evento ya guardado: sirve para editarlo y para volver a crearlo. */
export function borradorDeEvento(event: Event): EventDraft {
  return {
    title: event.title,
    description: event.description ?? '',
    date: extractDate(event.start_at),
    all_day: event.all_day,
    start_time: event.all_day ? '' : extractTime(event.start_at),
    end_time: event.end_at && !event.all_day ? extractTime(event.end_at) : '',
    child_id: event.child_id,
    member_id: event.member_id,
    kind: event.kind,
    end_date: isRangeKind(event.kind) && event.end_at ? extractDate(event.end_at) : '',
    birth_year: event.birth_year ? String(event.birth_year) : '',
    remind_before_minutes: event.remind_before_minutes ?? null,
  }
}

function localDay(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * El nombre con el que se guarda un evento al que no se le puso título.
 *
 * Vacaciones, descanso y festivo ya dicen lo que son por el tipo, pero `title` no
 * es nullable en la base y varios sitios lo enseñan: se rellena aquí para que
 * cada pantalla no se invente su propio texto. Un plan sí necesita nombre y el
 * validador lo exige.
 */
export function eventTitleOr(kind: EventKind, title: string): string {
  const limpio = title.trim()
  if (limpio) return limpio
  if (kind === 'vacaciones') return 'Vacaciones'
  if (kind === 'descanso') return 'Descanso'
  if (kind === 'festivo') return 'Festivo'
  return ''
}

/**
 * Los tipos que ocupan **días completos y llevan día final**: vacaciones,
 * descansos y festivos. Un plan es lo contrario. La base lo dice con la misma
 * regla, una restricción por tipo (`events_*_con_rango`).
 */
export const RANGE_KINDS: EventKind[] = ['vacaciones', 'descanso', 'festivo']

export function isRangeKind(kind: EventKind): boolean {
  return RANGE_KINDS.includes(kind)
}

/**
 * La antelación del aviso que se guarda de un borrador, o `null`.
 *
 * Solo un plan con hora admite aviso («30 minutos antes de las 00:00» sería una
 * alarma a medianoche). Lo decide una sola función para que el mock y Supabase
 * no se separen, y **descarta en vez de rechazar**: pasar un plan a «todo el
 * día» no es un error. La base lo repite en un `check`.
 */
export function antelacionDelAviso(
  draft: { kind: EventKind; all_day: boolean; remind_before_minutes: number | null },
): number | null {
  if (draft.kind !== 'evento' || draft.all_day) return null
  const minutos = draft.remind_before_minutes
  return ANTELACIONES_DE_AVISO.some(a => a.minutos === minutos) ? minutos : null
}

export function isVacation(event: Event): boolean {
  return event.kind === 'vacaciones'
}

export function isRestDay(event: Event): boolean {
  return event.kind === 'descanso'
}

/**
 * Un festivo: un día sin trabajo ni colegio.
 *
 * **No es una ausencia** (`isAbsence`): es una propiedad del día y afecta a toda
 * la casa; por eso se pinta en gris y no en la paleta de personas.
 */
export function isHoliday(event: Event): boolean {
  return event.kind === 'festivo'
}

/**
 * Un cumpleaños de alguien que **no es de la casa**.
 *
 * Los de la familia se deducen de la fecha de nacimiento y no se guardan
 * (`birthdays.ts`); alguien de fuera no tiene ficha, y darle una sería meterlo
 * en la familia, así que es un tipo de evento. Es de un solo día completo y
 * siempre serie anual (eso lo hace el sheet, no esta función).
 */
export function isBirthday(event: Event): boolean {
  return event.kind === 'cumple'
}

/**
 * El nombre propio de un festivo, o cadena vacía si no le pusieron uno.
 *
 * Un festivo sin título se guarda como "Festivo" (`eventTitleOr`), pero escribirlo
 * en una celda que ya lleva la trama de día libre repite lo mismo: solo
 * interesa un nombre propio ("Hispanidad").
 */
export function holidayName(event: Event): string {
  const limpio = event.title.trim()
  return limpio === eventTitleOr('festivo', '') ? '' : limpio
}

/**
 * Vacaciones y descansos juntos: los dos dicen quién no está disponible. No son
 * planes del día: no salen en la agenda sino en su bloque.
 */
export function isAbsence(event: Event): boolean {
  return isVacation(event) || isRestDay(event)
}

/**
 * Si un día es de ausencia **de la familia entera**: los adultos con cuenta,
 * todos fuera y todos por lo mismo. Se pinta como una sola franja amarilla
 * (`FAMILY_COLOR`) porque la celda solo pinta `MAX_FRANJAS` y con tres adultos
 * la tercera se perdía.
 *
 * - **Solo los adultos con cuenta** (`members`): no los adultos sin ella ni los
 *   hijos (con colegio, el día dejaría de ser "de la familia" casi siempre).
 * - **Hacen falta dos**: con un solo adulto, cada vacación suya sería amarilla.
 * - **Del mismo tipo**: vacaciones y descanso no se resumen en una palabra.
 *
 * Devuelve el tipo (para decir "la familia de vacaciones") o `null`, que es lo
 * normal. Colapsa solo a los adultos con cuenta: quien más esté fuera conserva
 * su franja (`franjasDeAusencia`), y el bloque "Vacaciones y descansos" sigue
 * listando a cada uno.
 */
export function familyAbsenceKind(
  events: Event[],
  members: FamilyMember[],
  day: Date | string,
): EventKind | null {
  if (members.length < 2) return null

  const delDia = events.filter(e => isAbsence(e) && eventCoversDay(e, day))
  // Vacaciones antes que descanso, el orden en que la celda apila las franjas.
  for (const kind of ['vacaciones', 'descanso'] as const) {
    const fuera = new Set(
      delDia.filter(e => e.kind === kind && e.member_id).map(e => e.member_id),
    )
    if (members.every(m => fuera.has(m.id))) return kind
  }
  return null
}

/**
 * Dónde empieza y dónde acaba un tramo de ausencia familiar, para redondear la
 * franja solo por fuera.
 *
 * No sirve `vacationEdges` (extremos **de un evento**): el tramo lo forman las
 * vacaciones de varias personas, así que se pregunta si el día de al lado
 * también es de la casa entera.
 */
export function familyAbsenceEdges(
  events: Event[],
  members: FamilyMember[],
  day: Date | string,
): { primero: boolean; ultimo: boolean } {
  const dia = typeof day === 'string' ? day.slice(0, 10) : localDay(day)
  const vecino = (pasos: number) => {
    // Mediodía, como en `daysBetween`: a las 00:00 un cambio de hora puede
    // devolver el mismo día o saltarse uno.
    const d = new Date(dia + 'T12:00:00')
    d.setDate(d.getDate() + pasos)
    return familyAbsenceKind(events, members, localDay(d))
  }
  const kind = familyAbsenceKind(events, members, dia)
  return {
    primero: vecino(-1) !== kind,
    ultimo:  vecino(1)  !== kind,
  }
}

/**
 * Cuántas franjas de ausencia caben en un día de la rejilla del mes, contando
 * la de la casa: más y la celda vuelve a ser un resumen en lugar de un sitio al
 * que ir.
 */
export const MAX_FRANJAS = 2

/**
 * Las ausencias que hay que pintar en un día **además** de la franja de la casa.
 *
 * **El amarillo habla por quien colapsa y por nadie más** (los adultos con
 * cuenta fuera por ese motivo): quien no tiene cuenta, como la abuela, y quien
 * está fuera por otro motivo conserva su franja.
 *
 * Orden: vacaciones primero y descansos después, el mismo en todos los sitios
 * que pintan (si no, el tramo cambiaría de altura al cruzar el mes).
 *
 * Las devuelve **todas**, sin recortar: el nombre accesible del día las cuenta
 * enteras. Quien pinte aplica `topeDeFranjas`.
 */
export function franjasDeAusencia(delDia: Event[], familia: EventKind | null): Event[] {
  return [...delDia.filter(isVacation), ...delDia.filter(isRestDay)]
    .filter(e => !(familia && e.member_id && e.kind === familia))
}

/**
 * Cuántas franjas sueltas caben, contando que la de la casa ya ocupa una (el
 * tope de la celda es el mismo con ella y sin ella).
 */
export function topeDeFranjas(familia: EventKind | null): number {
  return familia ? MAX_FRANJAS - 1 : MAX_FRANJAS
}

/**
 * Cuánto carril de franjas reserva cada día de la rejilla: **el máximo del mes**,
 * no el suyo ni el de su semana. Con el hueco reservado siempre (como hace
 * `DayActivity` con los puntos) los números arrancan a la misma altura en todas
 * las filas; por semanas las filas salían desiguales. Un mes sin ausencias no
 * reserva nada y uno con una sola paga 7 px por fila.
 */
export function carrilDeAusencias(franjasPorDia: number[]): number[] {
  // Un valor repetido a propósito: la celda pregunta por su día.
  const maximo = Math.max(0, ...franjasPorDia)
  return franjasPorDia.map(() => maximo)
}

/**
 * Un plan: algo que alguien hace a una hora o en un día concreto.
 *
 * Lo contrario son los tres tipos de rango: ninguno sale en Inicio, ni en la
 * lista de la agenda, ni en el aviso de las siete. Una regla, un sitio: no
 * reescribirla a mano en cada selector.
 */
export function isPlan(event: Event): boolean {
  return !isRangeKind(event.kind)
}

/**
 * Lo que cuenta como plan **en el resumen del día**: Inicio y el aviso de las
 * siete. Es `isPlan` menos los cumpleaños.
 *
 * Un cumpleaños es un plan para el calendario, pero en Inicio tiene bloque
 * propio: sin esta distinción saldría dos veces en la misma pantalla.
 */
export function isDigestPlan(event: Event): boolean {
  return isPlan(event) && !isBirthday(event)
}

/**
 * Devuelve si una persona concreta está de descanso en un día concreto.
 * Sirve para saber si "puedes contar con ella" cuando el calendario marca un
 * descanso, y acepta un miembro adulto o un hijo porque la app usa ambos.
 */
export function isPersonOffOnDay(
  events: Event[],
  assignee: { child_id: string | null; member_id: string | null } | null,
  day: Date | string,
): boolean {
  if (!assignee) return false
  const dia = typeof day === 'string' ? day.slice(0, 10) : localDay(day)

  return events.some(event => {
    if (!isRestDay(event)) return false
    if (assignee.member_id && event.member_id !== assignee.member_id) return false
    if (assignee.child_id && event.child_id !== assignee.child_id) return false
    return eventCoversDay(event, dia)
  })
}

export function isPersonAvailableOnDay(
  events: Event[],
  assignee: { child_id: string | null; member_id: string | null } | null,
  day: Date | string,
): boolean {
  return !isPersonOffOnDay(events, assignee, day)
}

/**
 * Días completos entre dos fechas, contando la primera y la última. Se usa
 * tanto sobre un evento guardado como sobre el formulario mientras se rellena,
 * así que recibe fechas sueltas en vez de un Event.
 */
export function daysBetween(desde: string, hasta: string): number {
  if (!desde || !hasta || hasta < desde) return 0
  const inicio = new Date(desde + 'T12:00:00')
  const fin = new Date(hasta + 'T12:00:00')
  return Math.round((fin.getTime() - inicio.getTime()) / 86_400_000) + 1
}

/** Cuántos días duran unas vacaciones ya guardadas. */
export function vacationLength(event: Event): number {
  return daysBetween(extractDate(event.start_at), extractDate(event.end_at ?? event.start_at))
}

/** Posición de un día dentro del rango, para dibujar los extremos del tramo. */
export function vacationEdges(event: Event, day: Date | string): { primero: boolean; ultimo: boolean } {
  const dia = typeof day === 'string' ? day.slice(0, 10) : localDay(day)
  return {
    primero: dia === extractDate(event.start_at),
    ultimo: dia === extractDate(event.end_at ?? event.start_at),
  }
}

/**
 * Si un plan de hoy ya ha pasado.
 *
 * Cuenta el final cuando lo hay (sin `end_at`, manda la hora de inicio). Un
 * evento de todo el día **nunca** ha pasado: no tiene hora.
 */
export function planYaPasado(event: Event, ahora: Date): boolean {
  if (event.all_day) return false
  const fin = new Date(event.end_at ?? event.start_at)
  return fin.getTime() < ahora.getTime()
}

/**
 * Si un evento **ya ha terminado**, para pintarlo más apagado en el calendario.
 *
 * No es lo mismo que `planYaPasado` (que cuenta un evento sin hora de fin como
 * pasado en cuanto empieza; aquí apagaría el dentista a las 10:01). Sin hora de
 * fin se supone `DURACION_SIN_HORA_FIN`, lo mismo que dibuja el eje de horas.
 *
 * Un evento de todo el día ha pasado cuando su día es anterior a hoy. **Las
 * ausencias no se apagan nunca**: son tramos, no citas que se cumplen.
 */
export function eventoYaPasado(event: Event, ahora: Date): boolean {
  if (isRangeKind(event.kind)) return false
  if (event.all_day) return extractDate(event.start_at) < localDay(ahora)
  const inicio = new Date(event.start_at).getTime()
  const fin = event.end_at ? new Date(event.end_at).getTime() : inicio + DURACION_SIN_HORA_FIN * 60_000
  return fin < ahora.getTime()
}

/**
 * Cuál de los planes de hoy es el siguiente: el que hay que mirar ahora.
 *
 * Se busca por hora y no por posición, para no depender del orden. Los de todo
 * el día quedan fuera (sin hora no son "el siguiente"). `null` cuando ya no
 * queda nada: el día está hecho.
 */
export function siguientePlan(events: Event[], ahora: Date): Event | null {
  let siguiente: Event | null = null
  for (const event of events) {
    if (event.all_day || planYaPasado(event, ahora)) continue
    if (!siguiente || event.start_at < siguiente.start_at) siguiente = event
  }
  return siguiente
}

/**
 * Parte los planes que vienen en tres: **mañana**, el resto de **esta semana** y
 * lo que ya cae en **la que viene**.
 *
 * Mañana tiene caja propia (como en la agenda, `tramoDeAgenda`). El segundo corte
 * es el **domingo**, no "dentro de tres días": en casa se habla de esta semana y
 * la que viene, así que un sábado la caja del medio queda vacía. Todo por día
 * natural: un plan de mañana a las 23:00 es de mañana.
 */
export function partirPlanesProximos(
  events: Event[],
  hoy: Date = new Date(),
): { manana: Event[]; proximos: Event[]; proximaSemana: Event[] } {
  // Constructor de tres partes: así el fin de mes cae en el siguiente sin milisegundos.
  const diaManana = localDay(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1))
  const finDeSemana = localDay(endOfWeek(hoy, { weekStartsOn: 1 }))
  const manana: Event[] = []
  const proximos: Event[] = []
  const proximaSemana: Event[] = []
  for (const event of events) {
    const dia = extractDate(event.start_at)
    // Mañana manda sobre el calendario: un domingo, el lunes es mañana antes que
    // ser la semana que viene.
    if (dia <= diaManana) manana.push(event)
    else if (dia <= finDeSemana) proximos.push(event)
    else proximaSemana.push(event)
  }
  return { manana, proximos, proximaSemana }
}

/** Un día de "lo que viene", con lo que cae en él en orden de hora. */
export interface DiaDePlanes {
  /** El día en yyyy-MM-dd, que es la clave con la que se compara en toda la app. */
  dia: string
  events: Event[]
}

/**
 * Junta en bloques los planes que caen el mismo día.
 *
 * El día es un rótulo encima de lo suyo y las filas se quedan con la hora.
 *
 * **Cuenta con que los planes vienen ordenados por fecha** (como los deja
 * `selectUpcomingEvents`): basta mirar el bloque anterior. Sin ordenar, un día
 * podría salir dos veces.
 */
export function agruparPlanesPorDia(events: Event[]): DiaDePlanes[] {
  const dias: DiaDePlanes[] = []
  for (const event of events) {
    const dia = extractDate(event.start_at)
    const ultimo = dias[dias.length - 1]
    if (ultimo && ultimo.dia === dia) ultimo.events.push(event)
    else dias.push({ dia, events: [event] })
  }
  return dias
}
