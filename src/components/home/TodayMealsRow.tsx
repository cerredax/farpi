'use client'

import { ChevronDown } from 'lucide-react'
import { memo, useState } from 'react'
import { SectionLink } from '@/components/ui/SectionLink'
import { MEAL_SLOT_META } from '@/lib/constants'
import { mealCourses } from '@/lib/meal-slots'
import { selectSortedMeals } from '@/lib/selectors'
import { useT } from '@/lib/i18n/contexto'
import type { MealPlan } from '@/types'

interface TodayMealsRowProps {
  meals: MealPlan[]
}

function esComidaOCena(meal: MealPlan) {
  return meal.slot === 'lunch' || meal.slot === 'dinner'
}

/**
 * El menú de hoy, dentro de la tarjeta del día: responde a la misma pregunta
 * que planes y tareas —"¿qué toca hoy?"— así que vive con ellos en vez de en
 * una tarjeta aparte al final de la pantalla.
 */
export const TodayMealsRow = memo(function TodayMealsRow({ meals }: TodayMealsRowProps) {
  const t = useT()
  const [mostrarTodas, setMostrarTodas] = useState(false)
  if (meals.length === 0) return null

  // En móvil, si hay varias franjas, se adelantan la comida y la cena cuando
  // están apuntadas. Si solo hay otras franjas, se leen todas al abrir Inicio.
  const menuResumible = meals.length > 2 && meals.some(esComidaOCena)

  return (
    <div className="flex flex-col">
      <h2 className="px-4 py-2 text-xs font-bold text-muted">{t.inicio.menu.titulo}</h2>
      <ul>
        {/* En el orden del día y no en el que llegan de la base, igual que en Comidas. */}
        {selectSortedMeals(meals).map(meal => {
          const { emoji } = MEAL_SLOT_META[meal.slot]
          const [primero, ...siguientes] = mealCourses(meal)
          const plegado = menuResumible && !mostrarTodas && !esComidaOCena(meal)
          return (
            <li key={meal.id} className={`${plegado ? 'hidden lg:flex' : 'flex'} items-center gap-3 border-t border-hairline px-4 py-2.5 lg:py-3`}>
              {/* 48 px, como la hora de los planes y el círculo de las tareas: los títulos de los tres bloques alineados. */}
              <span className="text-xl w-12 text-center flex-shrink-0" aria-hidden>{emoji}</span>
              <div className="flex-1 min-w-0">
                <span className="text-xs font-bold text-muted uppercase tracking-wide">{t.comun.franjas[meal.slot]}</span>
                <p className="font-semibold text-ink text-sm leading-snug">{primero}</p>
                {siguientes.length > 0 && (
                  <p className="text-xs text-muted leading-snug">{siguientes.join(' · ')}</p>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 border-t border-hairline px-4">
        {menuResumible && (
          <button
            type="button"
            className="flex min-h-11 items-center gap-1 rounded-lg text-left text-xs font-semibold text-primary-strong hover:underline lg:hidden"
            aria-expanded={mostrarTodas}
            onClick={() => setMostrarTodas(!mostrarTodas)}
          >
            {mostrarTodas ? t.inicio.menu.resumir : t.inicio.menu.verResto}
            <ChevronDown size={14} className={mostrarTodas ? 'rotate-180' : ''} aria-hidden />
          </button>
        )}
        <SectionLink href="/meals">{t.inicio.menu.verMenuSemanal}</SectionLink>
      </div>
    </div>
  )
})
