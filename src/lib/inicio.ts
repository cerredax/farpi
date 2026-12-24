import type { Event } from '@/types'

/**
 * Lo que Inicio decide con la hora y no con los datos: cuánto falta para el
 * siguiente plan. Vive aquí y no dentro de
 * `HomeView` porque se prueba sin navegador (`e2e/unit/inicio.spec.ts`).
 */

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
