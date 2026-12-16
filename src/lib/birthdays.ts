import { format, type Locale } from 'date-fns'
import { DIAS_AVISO_CUMPLE } from './constants'
import { extractDate, getLocalDateString, parseLocalDate } from './date-utils'
import { isBirthday } from './events'
import { capitalize } from './text'
import { cumpleanos } from './i18n/es/cumpleanos'
import { localeDeFechas } from './i18n/fechas'
import type { Diccionario } from './i18n'
import type { Event } from '@/types'

/**
 * Los cumpleaños de la casa **no son eventos**: se **deducen** de la fecha de
 * nacimiento de Ajustes, como dato derivado, sin nada que mantener ni
 * desincronizar. No se pueden editar, asignar ni tienen hora.
 *
 * Quien no es de la casa (la abuela, el amigo del cole) no tiene ficha, así que
 * se apunta en el calendario como un tipo de evento (`kind = 'cumple'`, ver
 * `events.ts`), y `cumplesDeLaCasa` junta los dos orígenes. Asimetría aceptada:
 * el de fuera se ve en el calendario y el de casa no.
 */

/**
 * Lo mínimo que hace falta para calcular un cumpleaños. Estructural a propósito:
 * en la app entran `Child` completos y en el cron solo las columnas leídas.
 */
export interface PersonaConCumple {
  name: string
  birth_date: string | null
}

export interface Cumple<P extends PersonaConCumple = PersonaConCumple> {
  persona: P
  /** El día en que toca celebrarlo, `yyyy-MM-dd`. */
  fecha: string
  /** Los años que cumple ese día. */
  edad: number
  /** Cuántos días faltan desde el día de referencia. `0` = hoy. */
  dias: number
}

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/

/**
 * El día del año en que se celebra. Un 29 de febrero en un año sin él lo
 * desplaza `Date` al 1 de marzo, que es lo que queremos (no se salta).
 */
function celebracion(ano: number, mes: number, dia: number): string {
  return getLocalDateString(new Date(ano, mes - 1, dia))
}

/**
 * El próximo cumpleaños de una persona: hoy si es hoy, y si ya pasó, el del año
 * que viene. Devuelve `null` cuando no hay fecha guardada, cuando no es una
 * fecha (`yyyy-MM-dd`) o cuando está en el futuro, que solo puede ser un error
 * al teclearla.
 */
export function proximoCumple<P extends PersonaConCumple>(
  persona: P,
  hoy = getLocalDateString(),
): Cumple<P> | null {
  const nacimiento = persona.birth_date
  if (!nacimiento || !FECHA_ISO.test(nacimiento) || nacimiento > hoy) return null

  const [anoNacimiento, mes, dia] = nacimiento.split('-').map(Number)
  const anoHoy = Number(hoy.slice(0, 4))

  let fecha = celebracion(anoHoy, mes, dia)
  if (fecha < hoy) fecha = celebracion(anoHoy + 1, mes, dia)

  return {
    persona,
    fecha,
    edad: Number(fecha.slice(0, 4)) - anoNacimiento,
    // Al mediodía, para que un cambio de hora no cambie los días (como `selectExpiryState`).
    dias: Math.round((parseLocalDate(fecha).getTime() - parseLocalDate(hoy).getTime()) / 86_400_000),
  }
}

/**
 * Los cumpleaños que caen dentro de la ventana, del más cercano al más lejano.
 *
 * Con `dias = 0` son los de hoy. Quien no tiene fecha guardada no sale (no se
 * pide "completar datos").
 */
export function proximosCumples<P extends PersonaConCumple>(
  personas: P[],
  hoy = getLocalDateString(),
  dias = DIAS_AVISO_CUMPLE,
): Cumple<P>[] {
  return personas
    .map(persona => proximoCumple(persona, hoy))
    .filter((cumple): cumple is Cumple<P> => cumple !== null && cumple.dias <= dias)
    .sort((a, b) => (a.dias !== b.dias ? a.dias - b.dias : a.persona.name.localeCompare(b.persona.name, 'es')))
}

/**
 * "8 años", "1 año". Los textos van al final y en castellano por defecto: así
 * la llama el aviso de las siete, que se queda en castellano.
 */
export function edadEnPalabras(edad: number, t: Diccionario['cumpleanos'] = cumpleanos): string {
  return t.edad(edad)
}

/**
 * Cuándo es, dicho como se diría en casa: "Hoy", "Mañana" o "Jue 4 sep". Vive
 * aquí porque lo usan Inicio y la lista de Cumpleaños y debe decirse igual.
 */
export function diaDeCumple(
  fecha: string,
  dias: number,
  t: Diccionario['cumpleanos'] = cumpleanos,
  locale: Locale = localeDeFechas('es'),
): string {
  if (dias === 0) return t.hoy
  if (dias === 1) return t.manana
  return capitalize(format(parseLocalDate(fecha), t.formatoDia, { locale }))
}

/**
 * Un cumpleaños listo para enseñar, venga de una ficha de Ajustes o de un
 * evento del calendario.
 */
export interface CumpleEnCasa {
  /** Clave para la lista. Es el id de la persona o el del evento. */
  id: string
  nombre: string
  /** El día que se celebra, `yyyy-MM-dd`. */
  fecha: string
  /** Cuántos días faltan. `0` = hoy. */
  dias: number
  /** Los años que cumple, o `null` si nadie puso el año de nacimiento. */
  edad: number | null
  /** El color de la persona; `null` para quien no es de la casa y no tiene. */
  color: string | null
  /** Si está apuntado en el calendario (de fuera) o deducido de Ajustes (de casa): dónde se cambia. */
  apuntado: boolean
}

/**
 * Todos los cumpleaños a la vista, los de casa (`proximosCumples`) y los
 * apuntados (la fila del año que cae dentro de la ventana), del más cercano al
 * más lejano. A igualdad de día, por nombre, para que la lista no baile.
 */
export function cumplesDeLaCasa<P extends PersonaConCumple & { id: string; color: string }>(
  personas: P[],
  eventos: Event[],
  hoy = getLocalDateString(),
  dias = DIAS_AVISO_CUMPLE,
): CumpleEnCasa[] {
  const deCasa: CumpleEnCasa[] = proximosCumples(personas, hoy, dias).map(cumple => ({
    id: cumple.persona.id,
    nombre: cumple.persona.name,
    fecha: cumple.fecha,
    dias: cumple.dias,
    edad: cumple.edad,
    color: cumple.persona.color,
    apuntado: false,
  }))

  const apuntados: CumpleEnCasa[] = []
  for (const evento of eventos) {
    if (!isBirthday(evento)) continue
    const fecha = extractDate(evento.start_at)
    if (fecha < hoy) continue
    const cuantos = Math.round((parseLocalDate(fecha).getTime() - parseLocalDate(hoy).getTime()) / 86_400_000)
    if (cuantos > dias) continue
    apuntados.push({
      id: evento.id,
      nombre: evento.title,
      fecha,
      dias: cuantos,
      edad: evento.birth_year ? Number(fecha.slice(0, 4)) - evento.birth_year : null,
      color: null,
      apuntado: true,
    })
  }

  return [...deCasa, ...apuntados].sort(
    (a, b) => (a.dias !== b.dias ? a.dias - b.dias : a.nombre.localeCompare(b.nombre, 'es')),
  )
}

/**
 * El cumpleaños de hoy —o el de mañana— dicho en una frase, para el aviso de las
 * siete. Vacía si ese día no cumple nadie.
 *
 * Con una sola persona se dice la edad, y solo cuando **se sabe** (de quien no
 * es de la casa casi nunca hay año); con varias no, para que la frase no se
 * haga ilegible.
 */
export function fraseDeCumplesDeLaCasa(cumples: CumpleEnCasa[], cuando: 'Hoy' | 'Mañana' = 'Hoy'): string {
  if (cumples.length === 0) return ''
  if (cumples.length === 1) {
    const [cumple] = cumples
    return cumple.edad === null
      ? `${cuando} es el cumpleaños de ${cumple.nombre}.`
      : `${cuando} ${cumple.nombre} cumple ${edadEnPalabras(cumple.edad)}.`
  }
  const nombres = cumples.map(c => c.nombre)
  return `${cuando} cumplen años ${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}.`
}

/** Un día con cumpleaños, con quienes los cumplen dentro. */
export interface DiaDeCumples {
  /** El día, `yyyy-MM-dd`. Es la clave del grupo. */
  fecha: string
  /** Cuántos días faltan. `0` = hoy. */
  dias: number
  cumples: CumpleEnCasa[]
}

/**
 * Los cumpleaños juntos por día, para decir el día una vez. Como
 * `agrupaCumplesPorMes`, **cuenta con que la lista llega ordenada por fecha**
 * (como la devuelve `cumplesDeLaCasa`): cierra el grupo en cuanto cambia el día.
 */
export function agrupaCumplesPorDia(cumples: CumpleEnCasa[]): DiaDeCumples[] {
  const dias: DiaDeCumples[] = []
  for (const cumple of cumples) {
    const ultimo = dias[dias.length - 1]
    if (ultimo && ultimo.fecha === cumple.fecha) {
      ultimo.cumples.push(cumple)
      continue
    }
    dias.push({ fecha: cumple.fecha, dias: cumple.dias, cumples: [cumple] })
  }
  return dias
}

/** Un mes de la lista de Cumpleaños, con los suyos dentro. */
export interface MesDeCumples {
  /** `yyyy-MM`. Es la clave del grupo en la lista. */
  clave: string
  /** "Septiembre", y "Septiembre 2027" cuando el mes ya no cae en este año. */
  titulo: string
  cumples: CumpleEnCasa[]
}

/**
 * Los cumpleaños repartidos por meses.
 *
 * **Cuenta con que la lista llega ordenada por fecha** (como la devuelve
 * `cumplesDeLaCasa`): cierra el mes en cuanto cambia la clave. Un mes que vuelve
 * a aparecer (la ventana son doce meses, no un año natural) es su propio grupo.
 * El año solo se escribe cuando no es el de hoy.
 */
export function agrupaCumplesPorMes(
  cumples: CumpleEnCasa[],
  hoy = getLocalDateString(),
  locale: Locale = localeDeFechas('es'),
): MesDeCumples[] {
  const anoDeHoy = hoy.slice(0, 4)
  const meses: MesDeCumples[] = []

  for (const cumple of cumples) {
    const clave = cumple.fecha.slice(0, 7)
    const ultimo = meses[meses.length - 1]
    if (ultimo && ultimo.clave === clave) {
      ultimo.cumples.push(cumple)
      continue
    }
    const ano = cumple.fecha.slice(0, 4)
    const nombre = capitalize(format(parseLocalDate(cumple.fecha), 'LLLL', { locale }))
    meses.push({ clave, titulo: ano === anoDeHoy ? nombre : `${nombre} ${ano}`, cumples: [cumple] })
  }

  return meses
}
