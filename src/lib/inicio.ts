import { addDays, isSameDay, startOfDay } from 'date-fns'
import { getLocalDateString } from '@/lib/date-utils'
import type { Event, Task } from '@/types'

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

/** Cuántos días enseña la semana de Inicio: hoy y los seis siguientes. */
export const DIAS_DE_LA_SEMANA_DE_INICIO = 7

/** Los días de la semana de Inicio: siete desde hoy, no de lunes a domingo. */
export function diasDeLaSemanaDeInicio(ahora: Date): Date[] {
  const hoy = startOfDay(ahora)
  return Array.from({ length: DIAS_DE_LA_SEMANA_DE_INICIO }, (_, i) => addDays(hoy, i))
}

/**
 * El día que enseña el detalle de la semana de Inicio: el que se tocó, o **hoy** si no se ha tocado
 * ninguno o si el tocado se ha salido de la ventana (la pantalla pasó la medianoche abierta).
 *
 * Fue mañana hasta el 28-12-2026: el detalle no repetía lo de la tarjeta de hoy, pero mañana salía marcado
 * en la semana sin haberlo tocado nadie y se leía como si fuera hoy. Ahora arranca en hoy y el detalle de
 * hoy se queda con lo que la tarjeta no dice (el tiempo, los festivos y quién falta; ver `DayPanel`).
 *
 * Lo leen dos: la semana, que pinta su detalle, y «Lo demás por hacer», que no repite lo que ese detalle ya
 * enseña (`tareasFueraDelDia`). Por eso vive aquí y no dentro de `SemanaDeInicio`.
 */
/**
 * **Si una página se está abriendo porque se ha recargado ella misma** (28-12-2026): la entrada de navegación del
 * documento es una recarga (`type: 'reload'`) y su dirección es la de esa página. Inicio la usa para que recargar
 * vuelva a hoy en «Esta semana» —el día tocado vive en `sessionStorage`, que sobrevive a la recarga— sin perder
 * lo que se quería al guardarlo: volver del calendario y seguir en el día elegido.
 *
 * Lo de la dirección importa porque la entrada es **del documento**, no de cada pantalla: tras recargar el
 * calendario, ir a Inicio por la barra sigue teniendo `type: 'reload'`, y eso no es recargar Inicio.
 */
export function esRecargaDe(navegacion: { type: string; name: string } | undefined, pathname: string): boolean {
  if (navegacion?.type !== 'reload') return false
  try {
    return new URL(navegacion.name).pathname === pathname
  } catch {
    return false
  }
}

export function diaElegidoDeLaSemana(ahora: Date, tocado: Date | null): Date {
  const dias = diasDeLaSemanaDeInicio(ahora)
  return (tocado && dias.find(d => isSameDay(d, tocado))) || dias[0]
}

/**
 * **«Lo demás por hacer» sin lo que el detalle de la semana ya enseña** (27-12-2026).
 *
 * Con el jueves elegido, «Llamar al seguro del coche» salía dos veces seguidas: en el detalle del jueves y, justo
 * debajo, en «Lo demás por hacer». Las del día elegido se quedan arriba y aquí se **cuentan** (`delDia`): resumir
 * no es esconder, y la línea dice cuántas hay y dónde. El detalle enseña las que vencen ese día —lo atrasado se
 * arrastra a hoy, y hoy ya no está en esta lista—, así que es la misma regla de `DayPanel`.
 */
export function tareasFueraDelDia(tareas: Task[], dia: Date): { resto: Task[]; delDia: number } {
  const clave = getLocalDateString(dia)
  const resto = tareas.filter(t => t.due_date !== clave)
  return { resto, delDia: tareas.length - resto.length }
}
