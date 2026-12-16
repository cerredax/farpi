/** El mes a mes: la serie de cuentas, la media de lo que queda y el cuadro de cuentas del año. */
import type { Budget, Expense, FixedEntry, FixedEntryOverride, MonthPlan } from '@/types'
import { cuentaDelMes } from './cuenta'
import { mesVecino } from './meses'
import { plantillaDelMes, type OrigenDelMes } from './plantilla'

export interface MesDeLaSerie {
  /** `YYYY-MM`. */
  mes: string
  entra: number
  sale: number
  /** `entra - sale`. **Negativo si ese mes se fue de las manos.** */
  queda: number
  origen: OrigenDelMes
}

/**
 * Los últimos `cuantos` meses, del más viejo al más nuevo.
 *
 * Los meses sin plan se van fuera, no salen a cero: «no gastasteis nada» y «de ese
 * mes no sabemos» no son lo mismo. Tampoco entra un mes cerrado vacío (sin plantilla
 * guardada y sin apuntes): afirma lo mismo que uno sin plan y, de colarse, sumaría
 * un mes al divisor de la media de `cuentasDelAño`. Se exige que no tenga apuntes
 * porque uno cerrado sin plantilla pero con gastos apuntados sí cuenta. El mes en
 * curso vacío se queda: ahí es que aún no ha pasado nada.
 *
 * `entra` y `sale` llevan los fijos de ese mes (de la copia congelada si está
 * cerrado) y lo apuntado a mano.
 */
export function serieDeMeses(
  mesFinal: string,
  cuantos: number,
  mesActual: string,
  fixed: FixedEntry[],
  overrides: FixedEntryOverride[],
  budgets: Budget[],
  planes: MonthPlan[],
  expenses: Expense[],
): MesDeLaSerie[] {
  // Se camina hacia atrás de uno en uno y se invierte al final: `mesVecino` sigue
  // siendo solo «el mes de al lado».
  const haciaAtras: string[] = []
  let cursor = mesFinal
  for (let i = 0; i < cuantos; i++) {
    haciaAtras.push(cursor)
    cursor = mesVecino(cursor, -1)
  }

  const meses: MesDeLaSerie[] = []

  for (const mes of haciaAtras.reverse()) {
    const plantilla = plantillaDelMes(mes, mesActual, fixed, overrides, budgets, planes)
    // Fuera el mes que nunca se cerró y el que aún no ha llegado (solo tendría
    // previsión). La función es pura y admite cualquier tramo.
    if (plantilla.origen === 'sin-plan' || plantilla.origen === 'por-venir') continue

    const cuenta = cuentaDelMes(plantilla, expenses, mes)
    const entra = cuenta.ingresosFijos + cuenta.ingresosApuntados
    const sale = cuenta.gastosFijos + cuenta.gastosApuntados

    // Cerrado, sin nada guardado y sin apuntes: cuenta como un mes sin plan.
    const vacio = plantilla.fijos.length === 0 && plantilla.partidas.length === 0
    if (plantilla.origen === 'copia' && vacio && entra === 0 && sale === 0) continue

    meses.push({ mes, entra, sale, queda: entra - sale, origen: plantilla.origen })
  }

  return meses
}

/**
 * Lo que se queda de media al mes, sobre los meses que hay en la serie; cero si no
 * hay ninguno. Se redondea al céntimo con `Math.round`, no se trunca.
 */
export function mediaQueQueda(serie: MesDeLaSerie[]): number {
  if (serie.length === 0) return 0
  return Math.round(serie.reduce((total, m) => total + m.queda, 0) / serie.length)
}

export interface CuentasDelAño {
  /** `YYYY`. */
  año: string
  /** Los meses de ese año **de los que consta algo**, del más viejo al más nuevo. */
  meses: MesDeLaSerie[]
  entra: number
  sale: number
  queda: number
  /** Lo que se queda de media al mes, sobre `meses.length`. Cero si no hay ninguno. */
  media: number
}

/**
 * Lo que ha entrado, salido y quedado **en un año natural**.
 *
 * Se apoya en `serieDeMeses`, que sabe qué mes se puede contar: pide los doce del
 * año y ella tira los que no tienen plan. Por eso `meses` puede traer menos de doce
 * y la pantalla tiene que decir **sobre cuántos** está hecha la media. El mes en
 * curso entra con sus fijos enteros y los apuntes que lleve, sin prorratear.
 */
export function cuentasDelAño(
  año: string,
  mesActual: string,
  fixed: FixedEntry[],
  overrides: FixedEntryOverride[],
  budgets: Budget[],
  planes: MonthPlan[],
  expenses: Expense[],
): CuentasDelAño {
  const meses = serieDeMeses(`${año}-12`, 12, mesActual, fixed, overrides, budgets, planes, expenses)
  const entra = meses.reduce((suma, m) => suma + m.entra, 0)
  const sale = meses.reduce((suma, m) => suma + m.sale, 0)
  return {
    año,
    meses,
    entra,
    sale,
    queda: entra - sale,
    // Al céntimo con `Math.round`, como `mediaQueQueda`.
    media: meses.length === 0 ? 0 : Math.round((entra - sale) / meses.length),
  }
}
