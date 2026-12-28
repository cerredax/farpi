import { format, parseISO, type Locale } from 'date-fns'
import { extractDate } from './date-utils'
import { eventCoversDay, familyAbsenceKind, isAbsence, isVacation, MAX_FRANJAS } from './events'
import { calendario as es } from './i18n/es/calendario'
import { localeDeFechas } from './i18n/fechas'
import type { Diccionario } from './i18n'
import type { Event, FamilyMember } from '@/types'

/**
 * Quién falta en los días que se ven: dónde va su franja y cómo se dice su periodo (27-12-2026).
 *
 * **Cada ausencia va a la misma altura durante todo su tramo.** Hasta entonces cada celda del mes apilaba
 * las suyas por su cuenta (vacaciones primero, descansos después), así que unas vacaciones que empezaban
 * solas arriba bajaban a la segunda línea el día que entraba el descanso de otra persona, y la línea se
 * rompía justo donde había que seguirla. Ahora se reparten carriles como se reparten aulas: por orden de
 * inicio, cada tramo se queda el primer carril libre **en todos sus días**, y lo conserva aunque otro día
 * le quede uno de más arriba vacío.
 */

export type TipoDeAusencia = 'vacaciones' | 'descanso'

/** Una franja de un día de la rejilla: de quién es (o de la casa entera), su carril y si ahí empieza o acaba. */
export interface FranjaDeAusencia {
  /** La ausencia, o `null` si es la franja de toda la casa (`familyAbsenceKind`). */
  evento: Event | null
  kind: TipoDeAusencia
  carril: number
  /** Si el tramo empieza ese día: la franja se redondea por la izquierda. */
  primero: boolean
  /** Si acaba ese día: se redondea por la derecha. */
  ultimo: boolean
}

export interface AusenciasDelDia {
  /** Las que caben (carril por debajo de `MAX_FRANJAS`), en orden de carril. */
  franjas: FranjaDeAusencia[]
  /** Cuántas hay ese día que no caben en la celda: se dicen con «+N» y enteras en el detalle. */
  ocultas: number
}

/** El día de al lado, en yyyy-MM-dd. A mediodía, como `daysBetween`: a las 00:00 un cambio de hora puede saltarse un día. */
export function diaVecino(dia: string, pasos: number): string {
  const d = new Date(`${dia}T12:00:00`)
  d.setDate(d.getDate() + pasos)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const n = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${n}`
}

/** Un trozo que pide carril: una ausencia, o un tramo seguido de la casa entera fuera. */
interface Pieza {
  evento: Event | null
  kind: TipoDeAusencia
  /** Los días de la rejilla en los que se pinta, en orden. */
  dias: string[]
}

/**
 * El orden en que se reparten los carriles: empieza antes, primero; a igualdad, la casa entera, después
 * las vacaciones y después los descansos (el orden de siempre); luego la más larga, y el `id` para que
 * dos iguales no bailen de un pintado a otro.
 */
function ordenDePiezas(a: Pieza, b: Pieza): number {
  return a.dias[0].localeCompare(b.dias[0])
    || Number(!!a.evento) - Number(!!b.evento)
    || Number(a.kind !== 'vacaciones') - Number(b.kind !== 'vacaciones')
    || b.dias.length - a.dias.length
    || (a.evento?.id ?? '').localeCompare(b.evento?.id ?? '')
}

/** Reparte los carriles: cada pieza se queda el primero que esté libre en **todos** sus días. */
function repartirCarriles(piezas: Pieza[]): Map<Pieza, number> {
  const ocupados = new Map<string, Set<number>>()
  const carriles = new Map<Pieza, number>()
  for (const pieza of [...piezas].sort(ordenDePiezas)) {
    let carril = 0
    while (pieza.dias.some(d => ocupados.get(d)?.has(carril))) carril++
    for (const d of pieza.dias) {
      if (!ocupados.has(d)) ocupados.set(d, new Set())
      ocupados.get(d)!.add(carril)
    }
    carriles.set(pieza, carril)
  }
  return carriles
}

/**
 * Las franjas de ausencia de cada día de la rejilla del mes (o de la semana de Inicio).
 *
 * - **La casa entera fuera** sigue siendo una sola franja amarilla (`familyAbsenceKind`), y las ausencias
 *   que resume no se pintan esos días; quien no entra en ella (la abuela, un hijo, otro motivo) conserva la suya.
 * - **Caben `MAX_FRANJAS`**: lo que cae en un carril de más no se pinta y se cuenta en `ocultas`.
 * - **`carriles`** es el alto que reserva cada celda, el mismo en toda la rejilla: así los números y los
 *   recuentos de una semana quedan a la misma altura haya o no ausencias ese día.
 *
 * Los extremos se miran en el calendario de verdad y no en la rejilla: unas vacaciones que empezaron el mes
 * pasado no se redondean el día 1.
 */
export function franjasDeLosDias(
  events: Event[],
  members: FamilyMember[],
  dias: string[],
): { porDia: Map<string, AusenciasDelDia>; carriles: number } {
  const ausencias = events.filter(isAbsence)

  // La casa entera, día por día, con caché: los extremos preguntan también por los días de al lado.
  const cache = new Map<string, TipoDeAusencia | null>()
  const deLaCasa = (dia: string): TipoDeAusencia | null => {
    if (!cache.has(dia)) cache.set(dia, familyAbsenceKind(ausencias, members, dia) as TipoDeAusencia | null)
    return cache.get(dia)!
  }
  // Si una ausencia se pinta suelta un día: la cubre y no la resume la franja de la casa.
  const suelta = (evento: Event, dia: string) =>
    eventCoversDay(evento, dia) && !(evento.member_id && deLaCasa(dia) === evento.kind)

  const piezas: Pieza[] = []
  // Los tramos seguidos de la casa entera fuera por lo mismo.
  let tramo: Pieza | null = null
  for (const dia of dias) {
    const kind = deLaCasa(dia)
    if (kind && tramo && tramo.kind === kind && tramo.dias[tramo.dias.length - 1] === diaVecino(dia, -1)) {
      tramo.dias.push(dia)
    } else if (kind) {
      tramo = { evento: null, kind, dias: [dia] }
      piezas.push(tramo)
    } else {
      tramo = null
    }
  }
  for (const evento of ausencias) {
    const suyos = dias.filter(d => suelta(evento, d))
    if (suyos.length > 0) piezas.push({ evento, kind: evento.kind as TipoDeAusencia, dias: suyos })
  }

  const carriles = repartirCarriles(piezas)
  const porDia = new Map<string, AusenciasDelDia>(dias.map(d => [d, { franjas: [], ocultas: 0 }]))
  let maximo = -1
  for (const pieza of piezas) {
    const carril = carriles.get(pieza)!
    maximo = Math.max(maximo, carril)
    for (const dia of pieza.dias) {
      const delDia = porDia.get(dia)!
      if (carril >= MAX_FRANJAS) { delDia.ocultas++; continue }
      const sigue = (pasos: number) => {
        const vecino = diaVecino(dia, pasos)
        return pieza.evento ? suelta(pieza.evento, vecino) : deLaCasa(vecino) === pieza.kind
      }
      delDia.franjas.push({ evento: pieza.evento, kind: pieza.kind, carril, primero: !sigue(-1), ultimo: !sigue(1) })
    }
  }
  for (const delDia of porDia.values()) delDia.franjas.sort((a, b) => a.carril - b.carril)

  return { porDia, carriles: Math.min(MAX_FRANJAS, maximo + 1) }
}

/** Una ausencia en la franja «Todo el día» del eje: qué columnas ocupa, en qué fila, y si sigue fuera. */
export interface TramoDeAusencia {
  evento: Event
  carril: number
  /** Índices de la primera y la última columna que ocupa, entre los días que se ven. */
  desde: number
  hasta: number
  /** Si empezó antes del primer día que se ve. */
  empezoAntes: boolean
  /** Si sigue después del último. */
  sigueDespues: boolean
}

/**
 * Las ausencias de los días del eje (la semana o el día), **una pieza por ausencia** que cruza las columnas
 * que ocupa, con su carril: en la semana se dibuja como una sola franja con un solo rótulo, y no como siete
 * etiquetas iguales y cortadas. Aquí no se agrupa a la casa entera: cada franja ya lleva su nombre escrito.
 * Todas, sin tope: el eje crece hacia abajo.
 */
export function tramosDeAusencia(events: Event[], dias: string[]): { tramos: TramoDeAusencia[]; filas: number } {
  if (dias.length === 0) return { tramos: [], filas: 0 }
  const piezas: Pieza[] = events
    .filter(isAbsence)
    .map(evento => ({ evento, kind: evento.kind as TipoDeAusencia, dias: dias.filter(d => eventCoversDay(evento, d)) }))
    .filter(p => p.dias.length > 0)
  const carriles = repartirCarriles(piezas)
  const primero = dias[0]
  const ultimo = dias[dias.length - 1]
  const tramos = piezas
    .map(p => ({
      evento: p.evento!,
      carril: carriles.get(p)!,
      desde: dias.indexOf(p.dias[0]),
      hasta: dias.indexOf(p.dias[p.dias.length - 1]),
      empezoAntes: extractDate(p.evento!.start_at) < primero,
      sigueDespues: extractDate(p.evento!.end_at ?? p.evento!.start_at) > ultimo,
    }))
    .sort((a, b) => a.carril - b.carril || a.desde - b.desde)
  return { tramos, filas: tramos.reduce((max, t) => Math.max(max, t.carril + 1), 0) }
}

/**
 * El periodo de una ausencia, entero y con su tipo: «Vacaciones del 15 al 21 de junio», «Descansa el 17 de
 * junio». El mes se dice una vez si no cambia («del 15 al 21 de junio»), las dos si cambia («del 28 de junio al
 * 3 de julio») y el año solo si cruza de año. Lo usan el detalle del día, la agenda y los nombres accesibles.
 */
export function periodoDeAusencia(
  event: Event,
  t: Diccionario['calendario'] = es,
  locale: Locale = localeDeFechas('es'),
): string {
  const frases = isVacation(event) ? t.ausencia.periodo.vacaciones : t.ausencia.periodo.descanso
  const inicio = extractDate(event.start_at)
  const fin = extractDate(event.end_at ?? event.start_at)
  const fecha = (dia: string, patron: string) => format(parseISO(dia), patron, { locale })
  if (inicio === fin) return frases.el(fecha(fin, t.formatos.diaYMes))

  const mismoAno = inicio.slice(0, 4) === fin.slice(0, 4)
  const mismoMes = mismoAno && inicio.slice(5, 7) === fin.slice(5, 7)
  const patron = mismoAno ? t.formatos.diaYMes : t.formatos.diaYMesYAno
  return frases.del(fecha(inicio, mismoMes ? 'd' : patron), fecha(fin, patron))
}

/**
 * Las fechas de una ausencia, **solas y cortas**, para la pastilla de la agenda (28-12-2026): «22 jun»,
 * «17–18 jun», «28 jun – 3 jul». El tipo no va escrito porque lo dicen el icono de la pastilla y el título del
 * bloque, y el nombre porque va una vez delante; la frase entera (`periodoDeAusencia`) es su nombre accesible.
 * Con «Descansa del 17 al 18 de junio» cabía una pastilla por renglón en un móvil, y ocho descansos de la
 * misma persona volvían a ser ocho líneas. Sin año: la agenda mira mes y medio desde hoy.
 */
export function fechasDeAusencia(
  event: Event,
  t: Diccionario['calendario'] = es,
  locale: Locale = localeDeFechas('es'),
): string {
  const inicio = extractDate(event.start_at)
  const fin = extractDate(event.end_at ?? event.start_at)
  const corta = (dia: string) => format(parseISO(dia), t.formatos.diaYMesCorto, { locale })
  if (inicio === fin) return corta(fin)
  if (inicio.slice(0, 7) === fin.slice(0, 7)) return `${format(parseISO(inicio), 'd', { locale })}–${corta(fin)}`
  return `${corta(inicio)} – ${corta(fin)}`
}

/**
 * Lo que dice de una ausencia la vista Día: el tipo y **hasta cuándo** («Vacaciones hasta el 21 de junio»),
 * que es lo que hace falta saber mirando un día. Si es de un solo día, su fecha.
 */
export function finDeAusencia(
  event: Event,
  t: Diccionario['calendario'] = es,
  locale: Locale = localeDeFechas('es'),
): string {
  const inicio = extractDate(event.start_at)
  const fin = extractDate(event.end_at ?? event.start_at)
  if (inicio === fin) return periodoDeAusencia(event, t, locale)
  const frases = isVacation(event) ? t.ausencia.periodo.vacaciones : t.ausencia.periodo.descanso
  return frases.hasta(format(parseISO(fin), t.formatos.diaYMes, { locale }))
}

/** El orden de las ausencias de un día en su detalle: por fecha de inicio, y a igualdad las vacaciones primero. */
export function ordenDeAusencias(a: Event, b: Event): number {
  return extractDate(a.start_at).localeCompare(extractDate(b.start_at))
    || Number(!isVacation(a)) - Number(!isVacation(b))
    || a.id.localeCompare(b.id)
}
