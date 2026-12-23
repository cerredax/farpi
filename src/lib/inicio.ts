import { getDayPeriod } from './date-utils'
import { siguientePlan } from './events'
import type { Event } from '@/types'

/**
 * Lo que Inicio decide con la hora y no con los datos: si ya toca pensar en
 * mañana y cuánto falta para el siguiente plan. Vive aquí y no dentro de
 * `HomeView` porque se prueba sin navegador (`e2e/unit/inicio.spec.ts`).
 */

/**
 * A partir de qué hora, con **todo lo de hoy ya hecho**, la caja de mañana sube.
 * Antes de ella el día todavía tiene tarde: a las 16:00 con la última cita
 * terminada nadie se pregunta qué hay mañana, se acaba de acordar de la compra.
 */
export const HORA_EN_QUE_SE_PIENSA_EN_MANANA = 18

/**
 * Si «Mañana» va **justo debajo de la tarjeta del día** en vez de en su sitio de
 * siempre, al final de lo que viene.
 *
 * Dos casos, y los dos son «ya no queda nada que hacer hoy»:
 *
 * - **De noche**, que es cuando el saludo ya dice «Buenas noches» (`getDayPeriod`,
 *   desde las 20:00). Sin mirar los planes: a esa hora la pregunta que se hace
 *   al acostarse es qué hay mañana, haya o no cosas pendientes.
 * - **Desde las 18:00 si ya no queda ningún plan con hora** (`siguientePlan`).
 *   Un día sin ninguno no cuenta como «ya hecho» por la mañana: por eso la hora
 *   manda también aquí. Lo de todo el día no cuenta, igual que en `siguientePlan`:
 *   no tiene hora y no se acaba.
 *
 * `ahora` es el reloj que ya usa el saludo, para que las dos cosas cambien en el
 * mismo minuto.
 */
export function mananaVaPrimero(ahora: Date, planesDeHoy: Event[]): boolean {
  if (getDayPeriod(ahora) === 'noche') return true
  return ahora.getHours() >= HORA_EN_QUE_SE_PIENSA_EN_MANANA && siguientePlan(planesDeHoy, ahora) === null
}

/** Cuánto falta para que empiece un plan. */
export interface CuantoFalta {
  /** `true` si ya ha empezado (y, por ser «el siguiente», todavía no ha terminado). */
  empezado: boolean
  /** Minutos enteros hasta el inicio, redondeados **hacia arriba**: nunca «en 0 min» antes de que empiece. */
  minutos: number
}

export function cuantoFalta(plan: Event, ahora: Date): CuantoFalta {
  const minutos = Math.ceil((new Date(plan.start_at).getTime() - ahora.getTime()) / 60_000)
  return minutos <= 0 ? { empezado: true, minutos: 0 } : { empezado: false, minutos }
}

/**
 * Una duración corta para decirla en voz alta: «25 min», «4 h», «1 h 30 min». Es
 * la misma en castellano y en inglés (las abreviaturas valen en los dos), así que
 * el idioma solo pone la preposición delante.
 */
export function duracionCorta(minutos: number): string {
  const horas = Math.floor(minutos / 60)
  const resto = minutos % 60
  if (horas === 0) return `${resto} min`
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`
}
