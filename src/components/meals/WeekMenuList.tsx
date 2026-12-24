'use client'

import { format, isSameDay } from 'date-fns'
import { Card } from '@/components/ui/Card'
import type { MEAL_SLOTS } from '@/lib/constants'
import { mealCourses } from '@/lib/meal-slots'
import { capitalize } from '@/lib/text'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import type { MealPlan } from '@/types'

interface WeekMenuListProps {
  weekDays: Date[]
  slots: typeof MEAL_SLOTS
  mealsByCell: Map<string, MealPlan>
  onEdit: (meal: MealPlan) => void
}

/**
 * **El menú de la semana como listado, junto a la rejilla** (24-12-2026, «que salga un listado de comidas también»).
 * Solo en escritorio. La rejilla es para **ver dónde hay hueco y tocarlo**; aquí cada día dice **lo que se come, con
 * los platos enteros** (en la celda se recortan) y solo lo que hay: una franja vacía no ocupa renglón. Para añadir se
 * usa la rejilla. Tocar una comida la edita, como en la rejilla.
 *
 * Los botones **no llevan `aria-label` propio** —su nombre es lo que dicen—, porque la rejilla ya tiene los suyos
 * («Editar comida del 17 jun») y dos con el mismo nombre en la página serían ambiguos.
 */
export function WeekMenuList({ weekDays, slots, mealsByCell, onEdit }: WeekMenuListProps) {
  const today = new Date()
  const diccionario = useT()
  const t = diccionario.comidas.semana
  const { formatos } = diccionario.comidas
  const franjas = diccionario.comun.franjas
  const locale = localeDeFechas(useIdioma())

  return (
    <section aria-label={t.listado} className="grid content-start gap-3 sm:max-[1439px]:grid-cols-2">
      {weekDays.map(day => {
        const dayKey = format(day, 'yyyy-MM-dd')
        const esHoy = isSameDay(day, today)
        const comidas = slots.flatMap(slot => {
          const meal = mealsByCell.get(`${dayKey}:${slot.key}`)
          return meal ? [{ slot, meal }] : []
        })

        return (
          <Card key={dayKey} padded={false} className={esHoy ? 'ring-1 ring-primary/30' : undefined}>
            <h3 className={`border-b border-hairline px-4 py-2 text-sm font-extrabold ${esHoy ? 'bg-primary-tint text-primary-strong' : 'text-ink'}`}>
              {capitalize(format(day, formatos.diaDeLista, { locale }))}
              {esHoy && <span className="ml-2 text-[11px] font-bold uppercase tracking-widest">{t.hoy}</span>}
            </h3>
            {comidas.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted">{t.sinMenu}</p>
            ) : (
              <ul className="divide-y divide-hairline">
                {comidas.map(({ slot, meal }) => {
                  const [primero, ...siguientes] = mealCourses(meal)
                  return (
                    <li key={slot.key}>
                      <button
                        type="button"
                        onClick={() => onEdit(meal)}
                        className="flex w-full items-start gap-3 px-4 py-2.5 text-left transition-colors hover:bg-canvas"
                      >
                        <span aria-hidden className="w-6 flex-shrink-0 pt-3 text-center text-base">{slot.emoji}</span>
                        <span className="flex min-h-11 min-w-0 flex-1 flex-col justify-center">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-muted">{franjas[slot.key]}</span>
                          <span className="text-sm font-semibold text-ink">{primero}</span>
                          {siguientes.length > 0 && <span className="text-xs text-muted">{siguientes.join(' · ')}</span>}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        )
      })}
    </section>
  )
}
