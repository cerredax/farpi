/**
 * Marcar una tarea: cuándo se pregunta antes y qué se dice después.
 *
 * Hasta el 27-12-2026 cada pantalla decidía por su cuenta. Inicio y Tareas pedían
 * confirmación a una tarea que no era de hoy, y la agenda y el detalle del día del
 * calendario la marcaban sin preguntar: la tarea de mañana se cerraba de un toque en
 * un sitio y pedía permiso en otro. Y el aviso de después decía «Hecho» siempre,
 * también cuando lo que había pasado era que una tarea diaria se había ido a mañana.
 */
import { addDays, format } from 'date-fns'
import type { Locale } from 'date-fns'
import { parseLocalDate } from './date-utils'
import type { Task } from '@/types'

/** Lo que queda escrito en la tarea después de marcarla, según el repositorio. */
export interface ResultadoDeMarcar {
  completed: boolean
  due_date: string | null
}

/**
 * Si marcarla pide confirmación: **una tarea pendiente con fecha que no es hoy**,
 * tanto si es para otro día como si va atrasada. Es el criterio que ya tenían Inicio
 * y Tareas, y desde el 27-12-2026 el de toda la app. Desmarcar no pregunta nunca: es
 * deshacer, y lo que se deshace sin querer se vuelve a marcar.
 */
export function pideConfirmarAlMarcar(task: Pick<Task, 'completed' | 'due_date'>, hoy: string): boolean {
  return !task.completed && !!task.due_date && task.due_date !== hoy
}

/** Qué ha pasado al marcar, deducido de cómo estaba y de cómo ha quedado. */
export type QueHizoMarcar =
  | { tipo: 'hecha' }
  | { tipo: 'pendiente' }
  /** Una que se repite: no se cierra, se va a la siguiente vez. */
  | { tipo: 'siguiente'; fecha: string }
  /** La última de una serie con final: ahí sí se cierra. */
  | { tipo: 'ultima' }

export function queHizoMarcar(previo: Pick<Task, 'completed' | 'recurrence'>, resultado: ResultadoDeMarcar): QueHizoMarcar {
  if (previo.completed) return { tipo: 'pendiente' }
  if (previo.recurrence === 'none') return { tipo: 'hecha' }
  if (resultado.completed || !resultado.due_date) return { tipo: 'ultima' }
  return { tipo: 'siguiente', fecha: resultado.due_date }
}

export interface TextosAlMarcar {
  hecho: string
  otraVezPendiente: string
  ultimaDeLaSerie: string
  /** «Hecha hoy · Próxima vez, mañana». */
  proximaVez: (cuando: string) => string
  manana: string
  /** La fecha de la próxima vez cuando no es mañana: «27 jun». */
  formatoProxima: string
}

/**
 * El texto del aviso con «Deshacer». La próxima vez se dice como se diría en casa:
 * «mañana» si lo es, y si no el día y el mes. La fecha es la que devolvió el
 * repositorio, no una calculada aquí: si algún día cambia cómo avanza una serie, el
 * aviso no puede contar otra cosa.
 */
export function textoAlMarcar(que: QueHizoMarcar, hoy: string, textos: TextosAlMarcar, locale?: Locale): string {
  switch (que.tipo) {
    case 'hecha': return textos.hecho
    case 'pendiente': return textos.otraVezPendiente
    case 'ultima': return textos.ultimaDeLaSerie
    case 'siguiente': {
      const manana = format(addDays(parseLocalDate(hoy), 1), 'yyyy-MM-dd')
      const cuando = que.fecha === manana
        ? textos.manana
        : format(parseLocalDate(que.fecha), textos.formatoProxima, locale ? { locale } : undefined)
      return textos.proximaVez(cuando)
    }
  }
}
