'use client'

import { useMemo, useState } from 'react'
import { addDays, format, startOfDay } from 'date-fns'
import { useStore } from '@/lib/store-context'
import { getLocalDateString } from '@/lib/date-utils'
import { selectMealsByCell, selectOccupiedMealSlots, selectSortedMeals } from '@/lib/selectors'
import { filterMealsBySlots, visibleMealSlots } from '@/lib/meal-slots'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import type { MealPlan, MealSlot } from '@/types'

type ViewMode = 'today' | 'week'

function weekFrom(start: Date) {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

/** Estado de la pantalla de comidas: pestañas, semana visible y sheets. */
export function useMealsState() {
  const { todayMeals, meals, mealSlots, createMeal, copyMealDay, updateMeal, deleteMeal } = useStore()
  const { comidas: t } = useT()
  const locale = localeDeFechas(useIdioma())

  const [viewMode, setViewMode] = useState<ViewMode>('today')
  const [desktopWeekOffset, setDesktopWeekOffset] = useState(0)
  // Semanas que se ha avanzado (o retrocedido) desde hoy en el móvil. Cada paso son siete días.
  const [mobileWeekOffset, setMobileWeekOffset] = useState(0)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editingMeal, setEditingMeal] = useState<MealPlan | null>(null)
  const [sheetMode, setSheetMode] = useState<'create' | 'edit'>('create')
  const [sheetDate, setSheetDate] = useState<string | undefined>()
  const [sheetSlot, setSheetSlot] = useState<MealSlot | undefined>()
  const [copySheetOpen, setCopySheetOpen] = useState(false)
  const [copySourceDate, setCopySourceDate] = useState<string | null>(null)

  const sheetKey = editingMeal
    ? `edit-${editingMeal.id}`
    : `create-${sheetDate ?? 'default'}-${sheetSlot ?? 'default'}`
  const copySheetKey = `copy-${copySheetOpen ? 'open' : 'closed'}-${copySourceDate ?? 'none'}`

  // Las franjas que la familia quiere ver (Ajustes → Comidas). Las filas de la
  // semana salen de aquí, así que apagar una la quita de la rejilla y de la lista
  // sin tocar lo que hubiera apuntado en ella. `todayMeals` ya viene filtrado del
  // store, que es de donde lo leen también Inicio y la pestaña "Hoy".
  const slots = useMemo(() => visibleMealSlots(mealSlots), [mealSlots])

  const sortedTodayMeals = selectSortedMeals(todayMeals)
  const mealsByCell = selectMealsByCell(meals)
  const occupiedSlots = selectOccupiedMealSlots(meals, sheetDate)
  const mealDates = useMemo(() => new Set(meals.map(meal => meal.date)), [meals])
  const copySourceMeals = useMemo(
    () => copySourceDate
      ? filterMealsBySlots(meals.filter(meal => meal.date === copySourceDate), mealSlots)
      : [],
    [copySourceDate, meals, mealSlots],
  )

  // Sin fecha se entiende "hoy": así todos los accesos abren el mismo
  // formulario y calculan igual las franjas ya ocupadas.
  function openCreate(date: string = getLocalDateString(), slot?: MealSlot) {
    setEditingMeal(null)
    setSheetDate(date)
    setSheetSlot(slot)
    setSheetMode('create')
    setSheetOpen(true)
  }

  function openEdit(meal: MealPlan) {
    setEditingMeal(meal)
    setSheetDate(undefined)
    setSheetSlot(undefined)
    setSheetMode('edit')
    setSheetOpen(true)
  }

  function openCopyDay(date: string) {
    setCopySourceDate(date)
    setCopySheetOpen(true)
  }

  // Semana móvil: los próximos siete días desde hoy, no la semana natural.
  // Empezando en lunes, un domingo se mostraban seis días ya pasados, que no
  // sirven para planificar. Es el mismo criterio que la agenda del calendario.
  //
  // **Y se puede pasar de semana** (30-09-2026): hasta entonces eran esos siete
  // días y no había más, así que planificar la semana que viene era imposible
  // desde el móvil. Cada paso mueve siete días a partir de hoy, no a la semana
  // natural, para que «la semana que viene» siga siendo lo que se puede
  // planificar y no un lunes-domingo con días pasados.
  const mobileWeekStart = addDays(startOfDay(new Date()), 7 * mobileWeekOffset)
  const mobileWeekEnd = addDays(mobileWeekStart, 6)
  const mobileWeek = {
    days: weekFrom(mobileWeekStart),
    isCurrent: mobileWeekOffset === 0,
    label: t.vista.rangoMovil(
      format(mobileWeekStart, t.formatos.diaYMes, { locale }),
      format(mobileWeekEnd, t.formatos.diaYMes, { locale }),
    ),
  }

  // Semana de escritorio: **la misma que la del móvil** (24-12-2026), siete días desde hoy y de siete en siete, no
  // lunes-domingo. Con la semana natural, un jueves la rejilla arrancaba con tres columnas ya pasadas; es el mismo
  // criterio que la agenda, la semana del calendario y la del móvil. «Hoy» vuelve a la de hoy.
  const desktopWeekStart = addDays(startOfDay(new Date()), 7 * desktopWeekOffset)
  const desktopWeekEnd = addDays(desktopWeekStart, 6)
  const desktopWeek = {
    start: desktopWeekStart,
    days: weekFrom(desktopWeekStart),
    label: t.vista.rangoEscritorio(
      format(desktopWeekStart, t.formatos.diaYMes, { locale }),
      format(desktopWeekEnd, t.formatos.diaMesYAno, { locale }),
    ),
    isCurrent: desktopWeekOffset === 0,
  }

  // El catálogo de platos no se mantiene a mano: es lo que la familia ya ha
  // cocinado, primeros y segundos por igual —un segundo del comedor es un plato
  // como cualquier otro y también sirve de sugerencia—.
  const historialPlatos = useMemo(
    () => meals.flatMap(meal => [meal.name, meal.second_course ?? '']).filter(plato => plato.length > 0),
    [meals],
  )

  return {
    todayMeals, sortedTodayMeals, mealsByCell, occupiedSlots, historialPlatos, meals,
    slots, mealSlots,
    hasMealsForDate: (date: string) => mealDates.has(date),
    viewMode, setViewMode,
    setDesktopWeekOffset, setMobileWeekOffset,
    mobileWeek, desktopWeek,
    sheetOpen, setSheetOpen, sheetMode, sheetKey, sheetDate, sheetSlot, editingMeal,
    copySheetOpen, setCopySheetOpen, copySheetKey, copySourceDate, copySourceMeals,
    openCreate, openEdit, openCopyDay,
    createMeal, updateMeal, deleteMeal, copyMealDay,
  }
}
