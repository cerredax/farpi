'use client'

import { useMemo, useState } from 'react'
import { useT } from '@/lib/i18n/contexto'
import { useStore } from '@/lib/store-context'
import {
  agrupaApuntesPorDia, agrupaApuntesPorMes, apuntesDelMes, buscaApuntes,
  cuentaDelMes, fijosDe, mesDe, mesesNavegables, partidasOrdenadas,
  plantillaDelMes, repartoDelMes, resumenPartidas, serieDeMeses,
  soloGastos, soloIngresos, sumaDe, sumaDeFijos,
  type FijoDelMes,
} from '@/lib/budgets'
import { agruparPresupuestos, titulosDePresupuestos } from '@/lib/quotes'
import { MINIMO_PARA_BUSCAR } from '@/lib/constants'
import { getLocalDateString } from '@/lib/date-utils'
import { centsToInput } from '@/lib/finanzas'
import type {
  Budget, BudgetDraft, Expense, ExpenseDraft, FixedEntry, FixedEntryDraft,
  FixedOverrideDraft, MovementKind, Quote, QuoteDraft,
} from '@/types'

export type PestañaFinanzas = 'mes' | 'resumen' | 'plantilla' | 'presupuestos'

/**
 * El estado de la pantalla de Finanzas: qué pestaña se mira, qué mes y qué sheet
 * está abierto.
 *
 * El mes vive aquí y no en la URL: nadie enlaza a "las finanzas de julio" y cada
 * flecha llenaría el historial de pasos atrás.
 */
export function useFinanzasState() {
  const {
    fixedEntries, fixedOverrides, budgets, expenses, quotes, monthPlans, members, kids,
    closeMonthNow, reopenMonth, emptyMonth,
    createFixedEntry, updateFixedEntry, deleteFixedEntry,
    setFixedOverride, clearFixedOverride,
    createBudget, updateBudget, deleteBudget,
    createExpense, updateExpense, deleteExpense, deleteExpenses,
    createQuote, updateQuote, deleteQuote, setQuoteStatus,
  } = useStore()
  // Cómo se llama lo que no tiene nombre propio en el reparto (sin partida, otras, de casa).
  const textosReparto = useT().finanzas.reparto

  const hoy = getLocalDateString(new Date())

  const [pestaña, setPestaña] = useState<PestañaFinanzas>('mes')
  const [mes, setMes] = useState(() => mesDe(hoy))
  /** Si en un mes por venir se ha pedido la previsión. Se cierra al cambiar de mes. */
  const [previsionAbierta, setPrevisionAbierta] = useState(false)
  /** Lo que se busca. No se borra al cambiar de mes ni de pestaña: cruza meses. */
  const [busqueda, setBusqueda] = useState('')

  const [fixedSheetOpen, setFixedSheetOpen] = useState(false)
  const [editingFixed, setEditingFixed] = useState<FixedEntry | null>(null)
  const [kindNuevoFijo, setKindNuevoFijo] = useState<MovementKind>('ingreso')
  /**
   * El fijo que se ajusta **en el mes que se mira**, ya resuelto (importe del mes
   * y referencia): es una foto y no un id porque el sheet necesita las dos cifras.
   */
  const [ajustando, setAjustando] = useState<FijoDelMes | null>(null)
  const [ajusteSheetOpen, setAjusteSheetOpen] = useState(false)
  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  /**
   * Un apunte nuevo que nace con algo escrito (el de aceptar un presupuesto).
   * Estado aparte y no un `editingExpense` a medias: no es un apunte que exista.
   */
  const [apunteDeUnPresupuesto, setApunteDeUnPresupuesto] = useState<
    { quoteId: string; amount: string; description: string } | null
  >(null)
  const [budgetSheetOpen, setBudgetSheetOpen] = useState(false)
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null)
  const [quoteSheetOpen, setQuoteSheetOpen] = useState(false)
  const [editingQuote, setEditingQuote] = useState<Quote | null>(null)

  const mesActual = mesDe(hoy)

  // Qué valía en el mes que se mira: la plantilla viva si no ha terminado, la
  // copia congelada si terminó. Todo lo de «Este mes» cuelga de aquí.
  const plantilla = useMemo(
    () => plantillaDelMes(mes, mesActual, fixedEntries, fixedOverrides, budgets, monthPlans, previsionAbierta),
    [mes, mesActual, fixedEntries, fixedOverrides, budgets, monthPlans, previsionAbierta],
  )

  const resumen = useMemo(() => resumenPartidas(plantilla, expenses, mes), [plantilla, expenses, mes])
  const delMes = useMemo(() => apuntesDelMes(expenses, mes), [expenses, mes])
  const cuenta = useMemo(() => cuentaDelMes(plantilla, expenses, mes), [plantilla, expenses, mes])
  const ingresosFijos = useMemo(() => fijosDe(fixedEntries, 'ingreso'), [fixedEntries])
  const gastosFijos = useMemo(() => fijosDe(fixedEntries, 'gasto'), [fixedEntries])
  const partidasPlantilla = useMemo(() => partidasOrdenadas(budgets), [budgets])
  // «El día a día», con un rótulo por día.
  const porDias = useMemo(() => agrupaApuntesPorDia(delMes), [delMes])
  const totalPartidas = useMemo(
    () => budgets.reduce((total, b) => total + b.monthly_limit_cents, 0),
    [budgets],
  )
  const repartoPorPersona = useMemo(
    () => repartoDelMes(expenses, mes, members, kids, textosReparto),
    [expenses, mes, members, kids, textosReparto],
  )
  // La cabecera de «Estadísticas» cuenta los meses de la misma serie que el gráfico.
  // La serie termina en el mes de hoy aunque se esté mirando un mes anterior.
  const serie = useMemo(
    () => pestaña === 'resumen'
      ? serieDeMeses(mesActual, 6, mesActual, fixedEntries, fixedOverrides, budgets, monthPlans, expenses)
      : null,
    [pestaña, mesActual, fixedEntries, fixedOverrides, budgets, monthPlans, expenses],
  )

  const grupos = useMemo(() => agruparPresupuestos(quotes), [quotes])
  const titulos = useMemo(() => titulosDePresupuestos(quotes), [quotes])

  const copiaVacia = plantilla.origen === 'copia'
    && plantilla.fijos.length === 0
    && plantilla.partidas.length === 0

  // Los meses del desplegable del selector. Las flechas no los miran: llegan a
  // cualquier mes, y por eso esta lista puede ser finita.
  const meses = useMemo(
    () => mesesNavegables(mesActual, monthPlans, expenses, mes),
    [mesActual, monthPlans, expenses, mes],
  )

  // ─── Buscar ────────────────────────────────────────────────────────────────
  //
  // Lo encontrado manda sobre el mes: mientras haya algo escrito, «Este mes»
  // enseña los resultados y no la cuenta.
  const buscando = busqueda.trim().length > 0
  const encontrados = useMemo(
    () => buscaApuntes(expenses, budgets, busqueda),
    [expenses, budgets, busqueda],
  )
  /** Agrupados por mes. */
  const porMeses = useMemo(() => agrupaApuntesPorMes(encontrados), [encontrados])
  /** Y lo que suman. */
  const encontrado = useMemo(() => ({
    gastado: sumaDe(soloGastos(encontrados)),
    ingresado: sumaDe(soloIngresos(encontrados)),
  }), [encontrados])

  // Los sheets se remontan al cambiar de cosa editada, o los campos conservarían
  // los valores del anterior. Cada clave lleva delante de qué sheet es: los
  // cuatro cuelgan del mismo padre y dos hermanos con la misma clave dan un
  // `console.error` de React.
  const fixedKey = editingFixed ? `fijo-${editingFixed.id}` : `fijo-nuevo-${kindNuevoFijo}`
  // El mes entra en la clave: el mismo fijo en dos meses son dos formularios.
  const ajusteKey = ajustando ? `ajuste-${ajustando.fixedId}-${mes}` : 'ajuste-ninguno'
  // El que nace de un presupuesto lleva el id de este.
  const expenseKey = editingExpense
    ? `apunte-${editingExpense.id}`
    : apunteDeUnPresupuesto
      ? `apunte-presupuesto-${apunteDeUnPresupuesto.quoteId}`
      : `apunte-nuevo-${mes}`
  const budgetKey = editingBudget ? `partida-${editingBudget.id}` : 'partida-nueva'
  const quoteKey = editingQuote ? `pedido-${editingQuote.id}` : 'pedido-nuevo'

  return {
    hoy, mes, mesActual, meses,
    /** Ir a un mes (flechas o lista). **Cierra la previsión**, que se pidió para el mes anterior. */
    elegirMes: (destino: string) => {
      setMes(destino)
      setPrevisionAbierta(false)
    },
    esMesActual: mes === mesActual,
    /**
     * Si el plan de este mes está congelado (sus partidas no se editan desde
     * aquí). Lo que se congela es el plan, **no el día a día**: se puede seguir
     * apuntando en un mes ya cerrado.
     */
    planCongelado: plantilla.origen === 'copia',
    /**
     * Si las partidas que se ven son las **vivas** de la plantilla: solo entonces
     * se ofrece crear o tocar una. No es `!planCongelado`: un mes pasado que nunca
     * se cerró no tiene copia y tampoco tiene partidas propias que crear.
     */
    planVivo: plantilla.origen === 'plantilla' || plantilla.origen === 'por-venir',
    /**
     * Si el mes que se mira aún no ha empezado. Sale en cero mientras no tenga
     * nada, y sí se puede apuntar (para ver si ese mes cuadra); no se puede cerrar.
     */
    esPorVenir: plantilla.origen === 'por-venir',
    previsionAbierta,
    alternarPrevision: () => setPrevisionAbierta(v => !v),
    /** Se cierra a mano lo que ya ha empezado y no está cerrado: solo puede ser el mes de hoy. */
    sePuedeCerrarYa: plantilla.origen === 'plantilla',
    /** Y deshacerlo, mientras el mes siga siendo el de hoy. */
    sePuedeReabrir: plantilla.origen === 'copia' && mes === mesActual,
    /**
     * Un mes pasado con algo guardado se puede **poner a cero** (por si se cerró
     * con una plantilla que entonces no existía). Vacío no se ofrece.
     */
    sePuedePonerACero: plantilla.origen === 'copia' && mes < mesActual && !copiaVacia,
    /** Un mes cerrado del que no se guardó nada: de él no hay cuenta. */
    copiaVacia,
    cerrarMesYa: () => closeMonthNow(mes),
    reabrirMes: () => reopenMonth(mes),
    ponerMesACero: () => emptyMonth(mes),
    plantilla,

    pestaña, setPestaña,

    budgets, members, kids,
    resumen, delMes, porDias, cuenta, grupos, titulos,
    /** El buscador aparece a partir de `MINIMO_PARA_BUSCAR` apuntes, como en Listas y Documentos. */
    puedeBuscar: expenses.length >= MINIMO_PARA_BUSCAR,
    /** Cuántos hay en total, para el «Buscar en 128 apuntes…» del campo. */
    totalApuntes: expenses.length,
    busqueda, setBusqueda, buscando, encontrados, porMeses, encontrado,
    repartoPorPersona, serie,
    ingresosFijos, gastosFijos, partidasPlantilla, totalPartidas,
    totalIngresosFijos: sumaDeFijos(fixedEntries, 'ingreso'),
    totalGastosFijos: sumaDeFijos(fixedEntries, 'gasto'),

    fixedSheetOpen, setFixedSheetOpen, editingFixed, kindNuevoFijo, fixedKey,
    ajusteSheetOpen, setAjusteSheetOpen, ajustando, ajusteKey,
    expenseSheetOpen, setExpenseSheetOpen, editingExpense, expenseKey, apunteDeUnPresupuesto,
    budgetSheetOpen, setBudgetSheetOpen, editingBudget, budgetKey,
    quoteSheetOpen, setQuoteSheetOpen, editingQuote, quoteKey,

    abrirFijoNuevo(kind: MovementKind) {
      setEditingFixed(null)
      setKindNuevoFijo(kind)
      setFixedSheetOpen(true)
    },
    abrirFijo(fijo: FixedEntry) {
      setEditingFixed(fijo)
      setFixedSheetOpen(true)
    },
    /**
     * Tocar un fijo en el desglose de «Este mes» **ajusta ese mes**, no la
     * referencia: corregir un mes no debe cambiar el «esto suele costar X» de los
     * demás. La referencia se toca en «Fijos» (`abrirFijoPorId`).
     */
    abrirAjusteDelMes(fijo: FijoDelMes) {
      if (!fijo.fixedId) return
      setAjustando(fijo)
      setAjusteSheetOpen(true)
    },
    /**
     * Del sheet del ajuste a la referencia («Editar el fijo»). La línea solo
     * lleva el id: se busca el fijo vivo y, si no está, no se abre nada.
     */
    abrirFijoPorId(id: string) {
      const fijo = fixedEntries.find(f => f.id === id)
      if (!fijo) return
      setAjusteSheetOpen(false)
      setEditingFixed(fijo)
      setFixedSheetOpen(true)
    },
    abrirApunte(expense: Expense | null) {
      setEditingExpense(expense)
      setApunteDeUnPresupuesto(null)
      setExpenseSheetOpen(true)
    },
    /**
     * Apuntar el gasto de un presupuesto aceptado. Viaja lo que consta (importe y
     * para qué era), no la partida ni quién paga. No se crea nada solo: abre el
     * formulario de siempre con dos campos escritos; aceptar no es pagar.
     */
    abrirApunteDeUnPresupuesto(quote: Quote) {
      setEditingExpense(null)
      setApunteDeUnPresupuesto({
        quoteId: quote.id,
        amount: centsToInput(quote.amount_cents),
        description: quote.title.trim(),
      })
      setExpenseSheetOpen(true)
    },
    abrirPartida(budget: Budget | null) {
      setEditingBudget(budget)
      setBudgetSheetOpen(true)
    },
    /** Editar una partida desde su barra: solo lleva el id, se busca la viva y, si no está, no se abre nada. */
    abrirPartidaPorId(id: string) {
      const budget = budgets.find(b => b.id === id)
      if (!budget) return
      setEditingBudget(budget)
      setBudgetSheetOpen(true)
    },
    abrirPedido(quote: Quote | null) {
      setEditingQuote(quote)
      setQuoteSheetOpen(true)
    },

    guardarFijo(draft: FixedEntryDraft) {
      return editingFixed ? updateFixedEntry(editingFixed.id, draft) : createFixedEntry(draft)
    },
    /**
     * Guardar el ajuste del mes que se mira. Si coincide con la referencia se
     * guarda igual: `plantillaDelMes` ya no lo cuenta como ajuste.
     */
    guardarAjuste(draft: FixedOverrideDraft) {
      if (!ajustando?.fixedId) return Promise.resolve(false)
      return setFixedOverride(ajustando.fixedId, mes, draft)
    },
    /** Quitar el ajuste: ese mes vuelve a valer lo que diga la plantilla. */
    quitarAjuste() {
      if (!ajustando?.fixedId) return Promise.resolve(false)
      return clearFixedOverride(ajustando.fixedId, mes)
    },
    async guardarApunte(draft: ExpenseDraft) {
      const guardado = await (editingExpense ? updateExpense(editingExpense.id, draft) : createExpense(draft))
      if (!guardado) return false
      // El que viene de un presupuesto se apunta desde otra pestaña: se va a
      // verlo al mes donde ha caído, con la previsión abierta.
      if (apunteDeUnPresupuesto) {
        setMes(mesDe(draft.date))
        setPrevisionAbierta(true)
        setPestaña('mes')
      }
      return true
    },
    guardarPartida(draft: BudgetDraft) {
      return editingBudget ? updateBudget(editingBudget.id, draft) : createBudget(draft)
    },
    guardarPedido(draft: QuoteDraft) {
      return editingQuote ? updateQuote(editingQuote.id, draft) : createQuote(draft)
    },

    deleteFixedEntry, deleteExpense, deleteExpenses, deleteBudget, deleteQuote, setQuoteStatus,
  }
}

/** Lo que devuelve el hook, para las piezas que reciben el estado entero. */
export type EstadoFinanzas = ReturnType<typeof useFinanzasState>
