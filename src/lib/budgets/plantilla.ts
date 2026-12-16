/** La plantilla de un mes: qué fijos y qué partidas valían entonces, con el ajuste de ese mes si lo hay. */
import type { Budget, FixedEntry, FixedEntryOverride, MonthPlan, MovementKind } from '@/types'
import { mesVecino } from './meses'

/** Los fijos de un tipo, en el orden en el que se pintan. */
export function fijosDe(fixed: FixedEntry[], kind: FixedEntry['kind']): FixedEntry[] {
  return fixed
    .filter(f => f.kind === kind)
    .sort((a, b) => (a.sort_order === b.sort_order ? a.name.localeCompare(b.name, 'es') : a.sort_order - b.sort_order))
}

export function sumaDeFijos(fixed: FixedEntry[], kind: FixedEntry['kind']): number {
  return fixed.filter(f => f.kind === kind).reduce((total, f) => total + f.amount_cents, 0)
}

/** El ajuste de un fijo en un mes, si lo hay. Búsqueda lineal: son pocos ajustes por familia. */
export function ajusteDelMes(
  overrides: FixedEntryOverride[],
  fixedId: string,
  mes: string,
): FixedEntryOverride | undefined {
  return overrides.find(o => o.fixed_entry_id === fixedId && o.month === mes)
}

// `fixed_entries` y `budgets` son la plantilla: una cifra que vale hasta que se
// cambie, y por sí sola no sabe contar el pasado. Regla: **si el mes tiene copia,
// manda la copia; si no y el mes no ha terminado, refleja la plantilla —con el
// ajuste de ese mes, si lo tiene—.** Todo lo que necesita «El mes» pasa antes por
// aquí. El orden importa: preguntar por la copia primero es lo que permite cerrar
// un mes antes de tiempo.

/** Un fijo tal y como valía en un mes. Viene de la plantilla o de la copia. */
export interface FijoDelMes {
  key: string
  /**
   * El fijo **vivo** del que salió, o `null` si viene de la copia de un mes cerrado
   * (las líneas del plan guardan nombre e importe, no el fijo, y lo cerrado no se
   * toca). Deja abrirlo desde «El mes» sin ir a «Lo fijo».
   */
  fixedId: string | null
  kind: MovementKind
  name: string
  emoji: string | null
  /** Lo que valió **ese mes**: el ajuste si lo hay, y si no la referencia. */
  amountCents: number
  /**
   * La referencia de la plantilla, **solo cuando ese mes lleva ajuste** y no coincide
   * con `amountCents`; `null` el resto (una copia no sabe la de entonces). Distingue
   * «este mes son 150» de «ahora son 150».
   */
  referenciaCents: number | null
  childId: string | null
  memberId: string | null
  sortOrder: number
}

/** Una partida tal y como valía en un mes, con el límite que tenía entonces. */
export interface PartidaDelMes {
  /**
   * La partida viva de la que salió, o `null` si se borró tras cerrarse el mes. Casa
   * los gastos con su barra; el resto está copiado para que borrarla no deje hueco.
   */
  budgetId: string | null
  /** Clave estable para React. Cae en el id cuando lo hay. */
  key: string
  name: string
  emoji: string | null
  limiteCents: number
  sortOrder: number
}

/**
 * De dónde salen los números de un mes:
 *
 * - `plantilla` — el mes en curso sin cerrar: espejo de lo que hay puesto ahora.
 * - `copia` — un mes con su foto guardada (uno que terminó, o el actual cerrado a
 *   mano antes de tiempo).
 * - `sin-plan` — un mes terminado que nunca se cerró. No se inventa nada: enseñar la
 *   plantilla de hoy sería el error que esta pieza evita.
 * - `por-venir` — un mes que aún no ha empezado. **Sale en cero**; la previsión con
 *   la plantilla de hoy se pide aparte (`conPrevision`) y no se enseña de entrada,
 *   porque una cifra donde los demás meses llevan un saldo se lee como un saldo.
 */
export type OrigenDelMes = 'plantilla' | 'copia' | 'sin-plan' | 'por-venir'

export interface PlantillaDelMes {
  origen: OrigenDelMes
  fijos: FijoDelMes[]
  partidas: PartidaDelMes[]
}

function ordenar<T extends { sortOrder: number; name: string }>(lineas: T[]): T[] {
  return [...lineas].sort((a, b) => (
    a.sortOrder === b.sortOrder ? a.name.localeCompare(b.name, 'es') : a.sortOrder - b.sortOrder
  ))
}

/**
 * Los fijos, primero los que entran y luego los que salen. El `sort_order` empieza
 * en cero en cada tipo: ordenar la lista mezclada solo por él los intercalaría.
 */
function ordenarFijos(fijos: FijoDelMes[]): FijoDelMes[] {
  return [
    ...ordenar(fijos.filter(f => f.kind === 'ingreso')),
    ...ordenar(fijos.filter(f => f.kind === 'gasto')),
  ]
}

/**
 * Si algo de la plantilla **ya existía antes de que el mes terminara**: guarda contra
 * los meses inventados (una plantilla creada después de que el mes acabara nunca
 * estuvo en él). Se compara con el primer día del mes siguiente, así que algo creado
 * a mitad de mes sí cuenta.
 */
export function existiaEnElMes(createdAt: string, mes: string): boolean {
  return createdAt < `${mesVecino(mes, 1)}-01`
}

/**
 * Qué valía en un mes: la plantilla viva si el mes no ha terminado, y la copia
 * congelada si terminó.
 *
 * `mesActual` entra desde fuera para que sea pura y probable con cualquier mes.
 * `conPrevision` solo pinta en un mes que aún no ha llegado y por defecto va apagado.
 *
 * **Los ajustes de mes se aplican aquí y en ningún otro sitio**: la cuenta, el
 * desglose, la serie y el reparto los heredan. Un mes cerrado no los mira (su copia
 * ya guardó el importe, ajuste incluido), por eso un ajuste de hoy no mueve un mes
 * que terminó.
 */
export function plantillaDelMes(
  mes: string,
  mesActual: string,
  fixed: FixedEntry[],
  overrides: FixedEntryOverride[],
  budgets: Budget[],
  planes: MonthPlan[],
  conPrevision = false,
): PlantillaDelMes {
  const plan = planes.find(p => p.month === mes)

  if (!plan) {
    if (mes < mesActual) return { origen: 'sin-plan', fijos: [], partidas: [] }
    if (mes > mesActual && !conPrevision) return { origen: 'por-venir', fijos: [], partidas: [] }
    return {
      // Un mes por venir enseña la plantilla pero se marca aparte: es una previsión.
      origen: mes > mesActual ? 'por-venir' : 'plantilla',
      fijos: ordenarFijos(fixed.map(f => {
        const ajuste = ajusteDelMes(overrides, f.id, mes)
        return {
          key: f.id,
          fixedId: f.id,
          kind: f.kind,
          name: f.name,
          emoji: f.emoji,
          amountCents: ajuste?.amount_cents ?? f.amount_cents,
          // Un ajuste igual a la referencia no se cuenta como tal (se guarda igual).
          referenciaCents: ajuste && ajuste.amount_cents !== f.amount_cents ? f.amount_cents : null,
          childId: f.child_id,
          memberId: f.member_id,
          sortOrder: f.sort_order,
        }
      })),
      partidas: ordenar(budgets.map(b => ({
        budgetId: b.id,
        key: b.id,
        name: b.name,
        emoji: b.emoji,
        limiteCents: b.monthly_limit_cents,
        sortOrder: b.sort_order,
      }))),
    }
  }

  return {
    origen: 'copia',
    fijos: ordenarFijos(plan.lines.filter(l => l.line !== 'partida').map(l => ({
      key: l.id,
      // La copia no dice de qué fijo salió y un mes cerrado no se edita desde ahí.
      fixedId: null,
      kind: l.line as MovementKind,
      name: l.name,
      emoji: l.emoji,
      amountCents: l.amount_cents,
      // Tampoco sabe la referencia de entonces: la línea guarda el importe que tuvo.
      referenciaCents: null,
      childId: l.child_id,
      memberId: l.member_id,
      sortOrder: l.sort_order,
    }))),
    partidas: ordenar(plan.lines.filter(l => l.line === 'partida').map(l => ({
      budgetId: l.budget_id,
      key: l.id,
      name: l.name,
      emoji: l.emoji,
      limiteCents: l.amount_cents,
      sortOrder: l.sort_order,
    }))),
  }
}

/** Suma de los fijos de un tipo dentro de la plantilla ya resuelta de un mes. */
export function sumaDeLineas(fijos: FijoDelMes[], kind: MovementKind): number {
  return fijos.filter(f => f.kind === kind).reduce((total, f) => total + f.amountCents, 0)
}
