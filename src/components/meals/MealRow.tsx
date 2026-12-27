'use client'

import { Pencil } from 'lucide-react'
import { MEAL_SLOT_META } from '@/lib/constants'
import { mealCourses } from '@/lib/meal-slots'
import { useT } from '@/lib/i18n/contexto'
import type { MealPlan } from '@/types'

/** Fila de una comida en la lista de "Hoy". */
export function MealRow({ meal, onEdit }: { meal: MealPlan; onEdit: (meal: MealPlan) => void }) {
  const t = useT()
  const meta = MEAL_SLOT_META[meal.slot]
  // El primero va aparte y en negrita; el segundo y el postre, debajo. Un menú
  // de comedor son tres líneas, no una frase con puntos.
  const [primero, ...siguientes] = mealCourses(meal)
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="text-xl w-8 text-center flex-shrink-0">{meta.emoji}</span>
      <div className="flex-1 min-w-0">
        <span className="text-[11px] font-bold text-muted uppercase tracking-wide">{t.comun.franjas[meal.slot]}</span>
        <p className="font-semibold text-ink text-sm leading-snug">{primero}</p>
        {siguientes.map(plato => (
          <p key={plato} className="text-xs text-ink/70 leading-snug">{plato}</p>
        ))}
        {meal.notes && <p className="text-xs text-muted mt-0.5">{meal.notes}</p>}
      </div>
      {/* 44×44 de verdad (27-12-2026): era un círculo de 28 con el área ampliada solo hacia arriba y
          hacia abajo, así que de ancho seguía en 28. El círculo que se ve sigue siendo el de 28 (al
          pasar por encima); `-my-2 -mr-2` hacen que el botón no estire la fila ni mueva el lápiz. */}
      <button
        onClick={() => onEdit(meal)}
        aria-label={t.comidas.fila.editar(meal.name)}
        className="group -my-2 -mr-2 flex h-11 w-11 flex-shrink-0 items-center justify-center text-muted transition-colors hover:text-ink"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full transition-colors group-hover:bg-surface">
          <Pencil size={13} strokeWidth={1.8} aria-hidden />
        </span>
      </button>
    </div>
  )
}
