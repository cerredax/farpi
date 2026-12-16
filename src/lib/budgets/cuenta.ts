/** La cuenta del mes (cuánto queda), el resumen de cada partida y lo que se pasa del presupuesto. */
import type { Budget, Expense, FixedEntry, FixedEntryOverride, MonthPlan } from '@/types'
import { apuntesDelMes, soloGastos, soloIngresos, sumaDe } from './apuntes'
import { diasDelMes, mesVecino } from './meses'
import { plantillaDelMes, sumaDeLineas, type OrigenDelMes, type PartidaDelMes, type PlantillaDelMes } from './plantilla'

export interface CuentaDelMes {
  ingresosFijos: number
  gastosFijos: number
  /** Con lo que se cuenta antes de gastar nada: los fijos, restados. */
  paraElMes: number
  /** Lo apuntado a mano este mes, cada cosa por su lado. */
  gastosApuntados: number
  ingresosApuntados: number
  /** Lo que queda. **Negativo si el mes se ha ido de las manos.** */
  queda: number
  /** Si ese mes tenía algún fijo. Sin ninguno, `queda` no significa nada y la pantalla enseña otra cosa. */
  hayFijos: boolean
  /** De dónde salen las cifras de arriba. La pantalla lo dice cuando no es hoy. */
  origen: OrigenDelMes
}

/**
 * La cuenta del mes: con cuánto se contaba, qué se ha ido y qué queda.
 *
 * Usa los fijos **de ese mes**, no los de hoy (la plantilla ya viene resuelta). En un
 * mes sin plan guardado sale todo a cero y `hayFijos` en false, para que la tarjeta
 * enseñe lo gastado en vez de un "queda" inventado.
 */
export function cuentaDelMes(
  plantilla: PlantillaDelMes,
  expenses: Expense[],
  mes: string,
): CuentaDelMes {
  const ingresosFijos = sumaDeLineas(plantilla.fijos, 'ingreso')
  const gastosFijos = sumaDeLineas(plantilla.fijos, 'gasto')
  const delMes = apuntesDelMes(expenses, mes)
  const gastosApuntados = sumaDe(soloGastos(delMes))
  const ingresosApuntados = sumaDe(soloIngresos(delMes))
  const paraElMes = ingresosFijos - gastosFijos

  return {
    ingresosFijos,
    gastosFijos,
    paraElMes,
    gastosApuntados,
    ingresosApuntados,
    queda: paraElMes + ingresosApuntados - gastosApuntados,
    hayFijos: plantilla.fijos.length > 0,
    origen: plantilla.origen,
  }
}

export interface ResumenPartida {
  partida: PartidaDelMes
  /**
   * Los gastos que cuelgan de la partida ese mes, del más reciente al más antiguo.
   * Van aquí para que la fila enseñe exactamente lo que cuenta su cifra.
   */
  apuntes: Expense[]
  gastado: number
  /** Lo que queda. **Negativo si se ha pasado**, que es el caso que importa. */
  restante: number
  /** De 0 a 100 para pintar la barra. Se recorta arriba: la barra no se sale. */
  porcentaje: number
  pasado: boolean
}

/**
 * Cómo fue cada partida en un mes, con **el límite que tenía ese mes**.
 *
 * Devuelve **todas**, también las que no tienen gastos (esconderlas cambiaría la
 * forma de la pantalla). Solo mira los **gastos**: un ingreso no cuelga de ninguna
 * partida y, si contara, una devolución liberaría presupuesto.
 *
 * En un mes cerrado se casa por `budgetId`. Una partida borrada tras el cierre llega
 * con `budgetId` a null y sus gastos pasan a contarse en «sin partida».
 */
export function resumenPartidas(
  plantilla: PlantillaDelMes,
  expenses: Expense[],
  mes: string,
): ResumenPartida[] {
  // Por `apuntesDelMes`: sale ya ordenado como la lista del mes.
  const delMes = soloGastos(apuntesDelMes(expenses, mes))
  return plantilla.partidas.map(partida => {
    const apuntes = partida.budgetId === null
      ? []
      : delMes.filter(e => e.budget_id === partida.budgetId)
    const gastado = sumaDe(apuntes)
    const limite = partida.limiteCents
    return {
      partida,
      apuntes,
      gastado,
      restante: limite - gastado,
      porcentaje: Math.min(100, Math.round((gastado / limite) * 100)),
      pasado: gastado > limite,
    }
  })
}

// Cuatro cálculos puros: ritmo del mes en curso, los últimos meses, el desglose de
// uno y el reparto de lo que entra. Se calculan aquí para probarlos sin navegador y
// por sus casos raros (mes nunca cerrado, sin nada con que comparar, partida nueva).

/**
 * Lo gastado **acumulado día a día**, del 1 al último del mes. El índice 0 es el día
 * 1 y **nunca baja**, para comparar meses por su forma y no por sus picos. Solo
 * gastos: un ingreso lo convertiría en un saldo.
 */
export function gastoAcumulado(expenses: Expense[], mes: string): number[] {
  const dias = diasDelMes(mes)
  const porDia = new Array<number>(dias).fill(0)

  for (const gasto of soloGastos(apuntesDelMes(expenses, mes))) {
    // El día se corta de la cadena (un `Date` lo movería con el huso); el `min` deja
    // la función total ante un dato raro.
    const dia = Math.min(Number(gasto.date.slice(8, 10)), dias)
    porDia[dia - 1] += gasto.amount_cents
  }

  let llevado = 0
  return porDia.map(delDia => (llevado += delDia))
}

/**
 * El ritmo al que **se suele** gastar: la media, día a día, de los meses cerrados.
 *
 * Es la referencia de la línea del mes en curso. **Solo meses cerrados**, por eso
 * pide los planes: uno a medias arrastraría la media hacia abajo. En los meses
 * cortos el último día se repite hasta rellenar los 31. Devuelve `[]` si no hay
 * ningún mes cerrado con gasto: sin nada con que comparar no hay ritmo.
 */
export function ritmoHabitual(
  planes: MonthPlan[],
  expenses: Expense[],
  mesActual: string,
  dias = 31,
): number[] {
  const cerrados = planes
    .map(p => p.month)
    .filter(mes => mes < mesActual)
    .map(mes => gastoAcumulado(expenses, mes))
    .filter(acumulado => acumulado[acumulado.length - 1] > 0)

  if (cerrados.length === 0) return []

  return Array.from({ length: dias }, (_, i) => {
    const suma = cerrados.reduce(
      // El último día de un mes corto se estira: un cero hundiría la media de febrero.
      (total, acumulado) => total + acumulado[Math.min(i, acumulado.length - 1)],
      0,
    )
    return Math.round(suma / cerrados.length)
  })
}

/** Una partida que se pasa de su límite más veces de las que no. */
export interface PartidaQueSePasa {
  nombre: string
  /** En cuántos meses se pasó, de los `de` en los que existió y tuvo límite. */
  veces: number
  de: number
}

/**
 * Las partidas que **se pasan a menudo**, de la que más a la que menos: lo único de
 * la pestaña que señala algo arreglable (el límite está mal puesto, en «Lo fijo»).
 *
 * **Más de la mitad, y nunca con un solo mes**: pasarse una vez de dos es un mes
 * raro, no una costumbre. Mira los mismos meses y la misma plantilla de entonces que
 * la serie; los meses sin plan no cuentan para el denominador.
 */
export function partidasQueSePasan(
  mesFinal: string,
  cuantos: number,
  mesActual: string,
  fixed: FixedEntry[],
  overrides: FixedEntryOverride[],
  budgets: Budget[],
  planes: MonthPlan[],
  expenses: Expense[],
): PartidaQueSePasa[] {
  const cuenta = new Map<string, { veces: number; de: number }>()

  let cursor = mesFinal
  for (let i = 0; i < cuantos; i++, cursor = mesVecino(cursor, -1)) {
    const plantilla = plantillaDelMes(cursor, mesActual, fixed, overrides, budgets, planes)
    if (plantilla.origen === 'sin-plan' || plantilla.origen === 'por-venir') continue

    for (const resumen of resumenPartidas(plantilla, expenses, cursor)) {
      // Sin límite no se puede pasar de nada, y contarla diluiría a las que sí.
      if (resumen.partida.limiteCents <= 0) continue
      const previo = cuenta.get(resumen.partida.name) ?? { veces: 0, de: 0 }
      cuenta.set(resumen.partida.name, {
        veces: previo.veces + (resumen.pasado ? 1 : 0),
        de: previo.de + 1,
      })
    }
  }

  return [...cuenta.entries()]
    .map(([nombre, { veces, de }]) => ({ nombre, veces, de }))
    .filter(p => p.de > 1 && p.veces * 2 > p.de)
    .sort((a, b) => (b.veces / b.de) - (a.veces / a.de) || b.veces - a.veces)
}
