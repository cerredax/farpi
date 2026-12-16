/** Los meses como cadenas `YYYY-MM`: cortar, avanzar, rotular y decidir cuándo cierra uno. */
import { format, parseISO, type Locale } from 'date-fns'
import { es } from 'date-fns/locale'
import type { Expense, MonthPlan } from '@/types'

/**
 * El mes de una fecha `YYYY-MM-DD`, como `YYYY-MM`. Se corta la cadena y no se pasa
 * por `Date`, que la mueve de mes en cuanto hay un huso horario por medio.
 */
export function mesDe(fecha: string): string {
  return fecha.slice(0, 7)
}

/** El mes anterior o el siguiente, sobre `YYYY-MM`. */
export function mesVecino(mes: string, salto: 1 | -1): string {
  const [ano, m] = mes.split('-').map(Number)
  const total = ano * 12 + (m - 1) + salto
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${String((total % 12) + 1).padStart(2, '0')}`
}

/**
 * El mes en tres letras: `jun`, `sep`. Cabe bajo una barra a 390 px y en un chip de
 * la tira de meses; los doce miden igual, lo que deja alinearlos sin medir (su test
 * lo vigila). El `replace` es una red: otras locales de date-fns abrevian «sept.».
 */
export function mesCorto(mes: string, locale: Locale = es): string {
  return format(parseISO(`${mes}-01`), 'LLL', { locale }).replace('.', '')
}

/** Meses por delante del de hoy que se ofrecen siempre, aunque estén vacíos (seguro, matrícula, IBI). */
const MESES_POR_DELANTE = 3

/**
 * Qué meses se ofrecen para moverse por Finanzas, del más viejo al más nuevo.
 *
 * Por detrás llega hasta el primer mes con plan guardado o con un apunte; por
 * delante, tres meses fijos y los que hagan falta: un mes que tiene algo siempre
 * está en la lista. `mesMirado` entra aunque se haya quedado sin nada, para que la
 * tira nunca quede sin ningún mes marcado (p. ej. tras borrar el único apunte de
 * marzo estando en marzo).
 *
 * Pura y sin reloj: `mesActual` entra por argumento.
 */
export function mesesNavegables(
  mesActual: string,
  planes: MonthPlan[],
  expenses: Expense[],
  mesMirado?: string,
): string[] {
  const conAlgo = [
    ...planes.map(p => p.month),
    ...expenses.map(e => mesDe(e.date)),
    ...(mesMirado ? [mesMirado] : []),
  ]

  let desde = mesActual
  let hasta = mesActual
  for (let i = 0; i < MESES_POR_DELANTE; i++) hasta = mesVecino(hasta, 1)

  // Comparar `YYYY-MM` como cadenas ordena igual que por fecha.
  for (const mes of conAlgo) {
    if (mes < desde) desde = mes
    if (mes > hasta) hasta = mes
  }

  const meses: string[] = []
  for (let cursor = desde; cursor <= hasta; cursor = mesVecino(cursor, 1)) meses.push(cursor)
  return meses
}

/** Cuántos días tiene un `YYYY-MM`. El día 0 del siguiente es el último de este. */
export function diasDelMes(mes: string): number {
  const [ano, m] = mes.split('-').map(Number)
  return new Date(ano, m, 0).getDate()
}

/**
 * Si al abrir la app hay que cerrar el mes pasado. De ella sale que un mes
 * terminado enseñe lo que valía entonces y no la plantilla de hoy.
 *
 * No se cierra si ya está cerrado (el caso normal, sin consulta) ni si la familia
 * no existía ese mes: no se le inventa un pasado vacío.
 */
export function debeCerrarseElMesPasado(
  hoy: string,
  familiaCreada: string,
  planes: MonthPlan[],
): boolean {
  const mesPasado = mesVecino(mesDe(hoy), -1)
  if (planes.some(plan => plan.month === mesPasado)) return false
  return mesDe(familiaCreada) <= mesPasado
}
