/** En qué se va el dinero: el reparto por partida, el acumulado, la variación y lo que entra. */
import { resolveAssignee } from '../assignees'
import { normalizaParaBuscar } from '../text'
import type { Budget, Child, Expense, FamilyMember, FixedEntry, FixedEntryOverride, MonthPlan } from '@/types'
import { apuntesDelMes, soloGastos, soloIngresos, sumaDe } from './apuntes'
import { plantillaDelMes, sumaDeLineas, type PlantillaDelMes } from './plantilla'

/**
 * Los nombres que `repartoPorPartida`, `repartoAcumulado` y `repartoDelMes` ponen a
 * lo que no tiene uno propio. Son castellano por defecto, como los de `validators.ts`;
 * la pantalla pasa los de su idioma (`finanzas.reparto` del diccionario).
 */
export interface TextosDelReparto {
  sinPartida: string
  otras: string
  deCasa: string
}

const TEXTOS_DEL_REPARTO: TextosDelReparto = { sinPartida: 'Sin partida', otras: 'Otras', deCasa: 'De casa' }

export interface TrozoDelReparto {
  key: string
  nombre: string
  emoji: string | null
  total: number
  /** De 0 a 100, sobre el gasto total del mes. Para el arco y para el texto. */
  porcentaje: number
  /**
   * Cuánto ha cambiado frente al mes anterior, en por ciento. **`null` cuando no
   * hay con qué comparar**, que es la mitad de los casos y no es lo mismo que cero.
   * Lo rellena `conVariacion`; `repartoPorPartida` siempre lo deja a `null`.
   */
  variacion: number | null
}

/**
 * En qué se ha ido el dinero de un mes, de más a menos.
 *
 * Los gastos fijos entran uno por uno (el alquiler es el mayor gasto y un desglose
 * sin él no contesta la pregunta), y lo que no cuelga de ninguna partida entra como
 * «Sin partida». Se corta en `maximo` y el resto se junta en «Otras»: con doce
 * filas deja de ser un gráfico. Solo gastos.
 */
export function repartoPorPartida(
  plantilla: PlantillaDelMes,
  expenses: Expense[],
  mes: string,
  maximo = 7,
  textos: TextosDelReparto = TEXTOS_DEL_REPARTO,
): TrozoDelReparto[] {
  const gastos = soloGastos(apuntesDelMes(expenses, mes))
  const fijos = plantilla.fijos.filter(f => f.kind === 'gasto')
  const total = sumaDe(gastos) + fijos.reduce((suma, f) => suma + f.amountCents, 0)
  if (total === 0) return []

  const trozos: TrozoDelReparto[] = fijos.map(fijo => ({
    key: fijo.key,
    nombre: fijo.name,
    emoji: fijo.emoji,
    total: fijo.amountCents,
    porcentaje: 0,
    variacion: null,
  }))

  trozos.push(...plantilla.partidas
    .map(partida => ({
      key: partida.key,
      nombre: partida.name,
      emoji: partida.emoji,
      total: partida.budgetId === null
        ? 0
        : sumaDe(gastos.filter(g => g.budget_id === partida.budgetId)),
      porcentaje: 0,
      variacion: null,
    }))
    .filter(t => t.total > 0))

  const sinPartida = sumaDe(gastos.filter(g => !g.budget_id))
  if (sinPartida > 0) {
    trozos.push({ key: 'sin-partida', nombre: textos.sinPartida, emoji: null, total: sinPartida, porcentaje: 0, variacion: null })
  }

  trozos.sort((a, b) => b.total - a.total)

  const visibles = trozos.slice(0, maximo)
  const resto = trozos.slice(maximo)
  if (resto.length > 0) {
    visibles.push({
      key: 'otras',
      nombre: resto.length === 1 ? resto[0].nombre : textos.otras,
      emoji: resto.length === 1 ? resto[0].emoji : null,
      total: sumaDe2(resto),
      porcentaje: 0,
      variacion: null,
    })
  }

  return visibles.map(t => ({ ...t, porcentaje: Math.round((t.total / total) * 100) }))
}

/** Suma de trozos. `sumaDe` es de `Expense[]` y aquí ya no hay gastos, hay trozos. */
function sumaDe2(trozos: TrozoDelReparto[]): number {
  return trozos.reduce((total, t) => total + t.total, 0)
}

/**
 * El mismo reparto, diciendo **cuánto ha cambiado cada trozo** frente al mes
 * anterior. Va aparte de `repartoPorPartida` porque necesita dos meses.
 *
 * **Se casa por nombre y no por `key`**: la clave de un mes en curso es el id de la
 * partida y la de un mes cerrado el de su línea del plan; el nombre sí viaja.
 * **«Otras» nunca lleva variación** (agrupa lo que sobra, distinto cada mes). Y
 * `null` **no es cero**: un trozo que no existía antes no ha subido un 100 %.
 */
export function conVariacion(
  trozos: TrozoDelReparto[],
  delMesAnterior: TrozoDelReparto[],
): TrozoDelReparto[] {
  return trozos.map(trozo => {
    if (trozo.key === 'otras') return trozo
    const antes = delMesAnterior.find(t => t.key !== 'otras' && t.nombre === trozo.nombre)
    if (!antes || antes.total === 0) return trozo
    return { ...trozo, variacion: Math.round(((trozo.total - antes.total) / antes.total) * 100) }
  })
}

/**
 * En qué se ha ido el dinero **de varios meses juntos**, de más a menos:
 * `repartoPorPartida` sumado.
 *
 * **Se agrupa por nombre normalizado y no por clave**: la clave de un fijo es el id
 * de su línea y cada mes cerrado guarda la suya. Cada mes se resuelve con **su**
 * plantilla (copia congelada si se cerró, viva si es el de hoy); los meses sin plan
 * y los que no han llegado se saltan, como en la serie.
 */
export function repartoAcumulado(
  meses: string[],
  mesActual: string,
  fixed: FixedEntry[],
  overrides: FixedEntryOverride[],
  budgets: Budget[],
  planes: MonthPlan[],
  expenses: Expense[],
  maximo = 7,
  textos: TextosDelReparto = TEXTOS_DEL_REPARTO,
): TrozoDelReparto[] {
  /** nombre normalizado -> lo acumulado, con el nombre y el emoji tal y como se escribieron. */
  const porNombre = new Map<string, { nombre: string; emoji: string | null; total: number }>()

  const suma = (nombre: string, emoji: string | null, cents: number) => {
    if (cents <= 0) return
    const clave = normalizaParaBuscar(nombre)
    const visto = porNombre.get(clave)
    if (visto) {
      visto.total += cents
      // El emoji de la última vez que se vio con uno.
      if (emoji) visto.emoji = emoji
    } else {
      porNombre.set(clave, { nombre, emoji, total: cents })
    }
  }

  for (const mes of meses) {
    const plantilla = plantillaDelMes(mes, mesActual, fixed, overrides, budgets, planes)
    if (plantilla.origen === 'sin-plan' || plantilla.origen === 'por-venir') continue

    const gastos = soloGastos(apuntesDelMes(expenses, mes))

    for (const fijo of plantilla.fijos) {
      if (fijo.kind !== 'gasto') continue
      suma(fijo.name, fijo.emoji, fijo.amountCents)
    }
    for (const partida of plantilla.partidas) {
      if (partida.budgetId === null) continue
      suma(partida.name, partida.emoji, sumaDe(gastos.filter(g => g.budget_id === partida.budgetId)))
    }
    suma(textos.sinPartida, null, sumaDe(gastos.filter(g => !g.budget_id)))
  }

  const trozos: TrozoDelReparto[] = [...porNombre.entries()]
    .map(([clave, v]) => ({
      key: clave,
      nombre: v.nombre,
      emoji: v.emoji,
      total: v.total,
      porcentaje: 0,
      // Sin «mes anterior» con el que comparar: `null` es «no consta».
      variacion: null,
    }))
    .sort((a, b) => b.total - a.total)

  const total = trozos.reduce((s, t) => s + t.total, 0)
  if (total === 0) return []

  const visibles = trozos.slice(0, maximo)
  const resto = trozos.slice(maximo)
  if (resto.length > 0) {
    visibles.push({
      key: 'otras',
      nombre: textos.otras,
      emoji: null,
      total: resto.reduce((s, t) => s + t.total, 0),
      porcentaje: 0,
      variacion: null,
    })
  }

  return visibles.map(t => ({ ...t, porcentaje: Math.round((t.total / total) * 100) }))
}

export interface RepartoDeLoQueEntra {
  /** Los ingresos fijos más lo que haya entrado a mano. El denominador. */
  entra: number
  gastosFijos: number
  /** Lo gastado que cuelga de alguna partida del mes. */
  enPartidas: number
  /** Y lo gastado que no cuelga de ninguna. */
  otrosGastos: number
  /** Lo que sobra. **Negativo si el mes se fue de las manos.** */
  queda: number
}

/**
 * En qué se reparte **lo que entra**, no lo que sale: es la única que cambia el
 * denominador («¿cuánto de lo que ganamos se lleva el alquiler?»). Las cuatro partes
 * suman lo que entra por construcción (`queda` es el resto). Devuelve `null` si no
 * entra nada: sin denominador no hay proporción.
 */
export function repartoDeLoQueEntra(
  plantilla: PlantillaDelMes,
  expenses: Expense[],
  mes: string,
): RepartoDeLoQueEntra | null {
  const delMes = apuntesDelMes(expenses, mes)
  const entra = sumaDeLineas(plantilla.fijos, 'ingreso') + sumaDe(soloIngresos(delMes))
  if (entra === 0) return null

  const gastos = soloGastos(delMes)
  const conPartida = new Set(
    plantilla.partidas.map(p => p.budgetId).filter((id): id is string => id !== null),
  )
  const gastosFijos = sumaDeLineas(plantilla.fijos, 'gasto')
  const enPartidas = sumaDe(gastos.filter(g => g.budget_id && conPartida.has(g.budget_id)))
  const otrosGastos = sumaDe(gastos) - enPartidas

  return {
    entra,
    gastosFijos,
    enPartidas,
    otrosGastos,
    queda: entra - gastosFijos - enPartidas - otrosGastos,
  }
}

export interface Aportacion {
  key: string
  nombre: string
  color: string | null
  total: number
}

/**
 * Cuánto ha puesto cada uno este mes.
 *
 * Es **quién pagó**, no una cuenta de quién debe qué a quién: Farpi no lleva saldos
 * entre adultos a propósito. Lo pagado con la cuenta común (los dos ids a null) sale
 * como "De casa". **Solo cuenta lo que sale**: mezclar la nómina con la compra
 * desvirtuaría la línea.
 */
export function repartoDelMes(
  expenses: Expense[],
  mes: string,
  members: FamilyMember[],
  kids: Child[],
  textos: Pick<TextosDelReparto, 'deCasa'> = TEXTOS_DEL_REPARTO,
): Aportacion[] {
  const acumulado = new Map<string, Aportacion>()

  for (const gasto of soloGastos(apuntesDelMes(expenses, mes))) {
    const persona = resolveAssignee(gasto, members, kids)
    const key = persona?.key ?? 'casa'
    const previo = acumulado.get(key)
    if (previo) {
      previo.total += gasto.amount_cents
    } else {
      acumulado.set(key, {
        key,
        nombre: persona?.name ?? textos.deCasa,
        color: persona?.color ?? null,
        total: gasto.amount_cents,
      })
    }
  }

  return [...acumulado.values()].sort((a, b) => b.total - a.total)
}
