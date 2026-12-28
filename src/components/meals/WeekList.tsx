'use client'

import { Copy, Pencil, Plus } from 'lucide-react'
import { format, isSameDay } from 'date-fns'
import { Card } from '@/components/ui/Card'
import type { MEAL_SLOTS } from '@/lib/constants'
import { mealCourses } from '@/lib/meal-slots'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import type { MealPlan, MealSlot } from '@/types'
import { NombreDelDia } from './NombreDelDia'

interface WeekListProps {
  weekDays: Date[]
  /** Las franjas que se ven, ya filtradas por lo que la familia eligió en Ajustes. */
  slots: typeof MEAL_SLOTS
  mealsByCell: Map<string, MealPlan>
  onCreate: (date: string, slot: MealSlot) => void
  onEdit: (meal: MealPlan) => void
  onCopyDay: (date: string) => void
  hasMealsForDate: (date: string) => boolean
}

/**
 * La semana en vertical, un día detrás de otro.
 *
 * Es lo que se ve por debajo de `lg`, donde `WeekGrid` no cabe: la rejilla pide
 * 700 px de ancho, así que en un teléfono solo se veían dos días de siete y había
 * que arrastrar en horizontal sin ninguna pista de que se podía. Aquí caben los
 * siete, y las acciones son las mismas: tocar una comida la edita, tocar un hueco
 * la añade.
 */
export function WeekList({ weekDays, slots, mealsByCell, onCreate, onEdit, onCopyDay, hasMealsForDate }: WeekListProps) {
  const today = new Date()
  const diccionario = useT()
  const t = diccionario.comidas.semana
  const { formatos } = diccionario.comidas
  const franjas = diccionario.comun.franjas
  const locale = localeDeFechas(useIdioma())

  return (
    <div className="space-y-3">
      {weekDays.map(day => {
        const dayKey = format(day, 'yyyy-MM-dd')
        const esHoy = isSameDay(day, today)
        const tieneComidas = hasMealsForDate(dayKey)

        return (
          // Hoy, en el salmón de «hoy» de toda la app (27-12-2026; era el verde, que se queda para lo que se pulsa).
          // Su fondo lleva las esquinas de arriba redondeadas, 15 px (los 16 de `Card` menos su borde): cuadrado,
          // tapaba las de la tarjeta. No con `overflow-hidden` en la tarjeta, que cortaría el anillo de foco de las filas.
          <Card key={dayKey} padded={false} className={esHoy ? 'ring-1 ring-accent/40' : undefined}>
            {/* «Copiar menú» mide 44 px de alto (27-12-2026; eran 25) y la cabecera no crece: el relleno
                vertical lo pone el botón y no la fila. La fila deja 8 px a la derecha (`pr-2`) y no 16
                porque el botón ya trae su relleno: así la palabra acaba cerca del lápiz y del `+` de debajo. */}
            <div className={`flex min-h-11 items-center justify-between pl-4 pr-2 border-b border-hairline ${esHoy ? 'bg-hoy rounded-t-[15px]' : ''}`}>
              <NombreDelDia day={day} esHoy={esHoy} />
              <button
                type="button"
                onClick={() => onCopyDay(dayKey)}
                disabled={!tieneComidas}
                aria-label={t.copiarMenuDel(format(day, formatos.diaCorto, { locale }))}
                className={`flex min-h-11 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold transition-colors ${
                  // Desactivado sin menú, pero legible (28-12-2026; en `faint` parecía roto): lo separa el color.
                  tieneComidas ? 'text-primary-strong hover:bg-primary-tint' : 'text-muted cursor-not-allowed'
                }`}
              >
                <Copy size={11} strokeWidth={2.4} />
                {t.copiar}
              </button>
            </div>

            <ul className="divide-y divide-hairline">
              {slots.map(slot => {
                const meal = mealsByCell.get(`${dayKey}:${slot.key}`)
                // El primero en su línea y el resto debajo, no los tres
                // seguidos con puntos: en 390 px eso cortaba el postre siempre,
                // y el postre es justo lo que se mira. Tres renglones sí serían
                // un muro, así que el segundo y el postre comparten el segundo.
                const [primero, ...siguientes] = meal ? mealCourses(meal) : []
                return (
                  <li key={slot.key}>
                    {meal ? (
                      <button
                        type="button"
                        onClick={() => onEdit(meal)}
                        aria-label={t.editarDel(franjas[slot.key], format(day, formatos.diaCorto, { locale }))}
                        className="group flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-canvas"
                      >
                        <span className="w-6 flex-shrink-0 text-center text-base">{slot.emoji}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-bold uppercase tracking-wide text-muted">{franjas[slot.key]}</span>
                          <span className="block truncate text-sm font-semibold text-ink">{primero}</span>
                          {siguientes.length > 0 && (
                            <span className="block truncate text-xs text-muted">{siguientes.join(' · ')}</span>
                          )}
                        </span>
                        <Pencil size={13} className="flex-shrink-0 text-muted transition-colors group-hover:text-primary-strong" strokeWidth={1.9} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onCreate(dayKey, slot.key)}
                        aria-label={t.anadirPara(franjas[slot.key], format(day, formatos.diaCorto, { locale }))}
                        className="group flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-primary-tint"
                      >
                        <span className="w-6 flex-shrink-0 text-center text-base opacity-40">{slot.emoji}</span>
                        <span className="min-w-0 flex-1 text-sm text-muted transition-colors group-hover:text-primary-strong">
                          {franjas[slot.key]}
                        </span>
                        <Plus size={14} className="flex-shrink-0 text-muted transition-colors group-hover:text-primary-strong" strokeWidth={2.4} />
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </Card>
        )
      })}
    </div>
  )
}
