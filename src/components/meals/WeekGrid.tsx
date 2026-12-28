'use client'

import { Plus, Pencil, Copy } from 'lucide-react'
import { format, isSameDay } from 'date-fns'
import { Card } from '@/components/ui/Card'
import type { MEAL_SLOTS } from '@/lib/constants'
import { mealCourses } from '@/lib/meal-slots'
import { capitalize } from '@/lib/text'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import type { MealPlan, MealSlot } from '@/types'

interface WeekGridProps {
  weekDays: Date[]
  /** Las franjas que se ven, ya filtradas por lo que la familia eligió en Ajustes. */
  slots: typeof MEAL_SLOTS
  mealsByCell: Map<string, MealPlan>
  onCreate: (date: string, slot: MealSlot) => void
  onEdit: (meal: MealPlan) => void
  onCopyDay: (date: string) => void
  hasMealsForDate: (date: string) => boolean
  cellMinHeight?: number
}

/**
 * Las columnas, en clases y no en `style`: un `style` en línea gana a cualquier
 * clase y no se puede sobreescribir por ancho de pantalla.
 *
 * Un solo juego de valores, porque la rejilla **solo se pinta desde `lg`**: por
 * debajo manda `WeekList`, la semana en vertical. Y desde `lg` siempre está
 * `SideNav` llevándose 224 px del ancho, así que con los 132 + 7×104 = 860 de
 * la versión ancha la rejilla arrastraba en horizontal justo donde sobra sitio.
 * Apretadas a 124 + 7×84 = 712 entran enteras ya a 1024 px, donde hay 718.
 *
 * La de la franja medía 112 con 16 px de relleno a cada lado, y «Desayuno»
 * (64 px detrás de un emoji de 25 y un hueco de 8) no cabía en los 80 que
 * quedaban: no se puede partir y cruzaba la raya hasta el miércoles. Con 124 y
 * 12 px de relleno quedan 100, y el más largo pide 97 (28-12-2026).
 */
const COLUMNAS = 'grid-cols-[124px_repeat(7,minmax(84px,1fr))]'

/** Rejilla semanal de comidas (franjas × días). Solo se pinta desde `lg`. */
export function WeekGrid({
  weekDays,
  slots,
  mealsByCell,
  onCreate,
  onEdit,
  onCopyDay,
  hasMealsForDate,
  cellMinHeight = 118,
}: WeekGridProps) {
  const today = new Date()
  const diccionario = useT()
  const t = diccionario.comidas.semana
  const { formatos } = diccionario.comidas
  const franjas = diccionario.comun.franjas
  const locale = localeDeFechas(useIdioma())

  return (
    <Card padded={false} className="overflow-hidden">
      <div className="overflow-x-auto">
        <div className="min-w-0">
          <div className={`grid border-b border-surface bg-canvas ${COLUMNAS}`}>
            <div className="sticky left-0 z-20 bg-canvas border-r border-surface px-3 py-3">
              <p className="text-[11px] font-bold uppercase tracking-widest text-muted">{t.franja}</p>
            </div>
            {weekDays.map(day => {
              const dayKey = format(day, 'yyyy-MM-dd')
              const todayColumn = isSameDay(day, today)
              const hasMeals = hasMealsForDate(dayKey)
              return (
                <div
                  key={dayKey}
                  // Hoy, en el salmón de «hoy» de toda la app (27-12-2026; era el verde, que se queda
                  // para lo que se pulsa).
                  className={`px-3 py-3 text-center border-r last:border-r-0 border-surface ${
                    todayColumn ? 'bg-hoy' : 'bg-canvas'
                  }`}
                >
                  <p className={`text-[11px] font-bold uppercase tracking-widest ${todayColumn ? 'text-hoy-strong' : 'text-muted'}`}>
                    {capitalize(format(day, formatos.semanaCorta, { locale }))}
                  </p>
                  <p className={`text-sm font-extrabold mt-0.5 ${todayColumn ? 'text-hoy-strong' : 'text-ink'}`}>
                    {format(day, 'd')}
                  </p>
                  <button
                    type="button"
                    onClick={() => onCopyDay(dayKey)}
                    disabled={!hasMeals}
                    className={`mx-auto mt-2 flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold transition-colors ${
                      hasMeals
                        ? 'bg-white text-primary-strong shadow-sm hover:bg-primary-tint'
                        // Sin menú no hay nada que copiar y sigue desactivado, pero se lee (28-12-2026): en `faint`
                        // parecía roto. Lo que lo separa del activo es el color y que no lleva fondo ni sombra.
                        : 'text-muted cursor-not-allowed'
                    }`}
                    aria-label={t.copiarMenuDel(format(day, formatos.diaCorto, { locale }))}
                  >
                    <Copy size={10} strokeWidth={2.4} />
                    {t.copiar}
                  </button>
                  {todayColumn && (
                    <span className="inline-block w-1 h-1 rounded-full bg-hoy-strong mt-1" />
                  )}
                </div>
              )
            })}
          </div>

          {slots.map(slot => (
            <div
              key={slot.key}
              className={`grid border-b border-hairline last:border-b-0 ${COLUMNAS}`}
            >
              <div className="sticky left-0 z-10 bg-white border-r border-surface px-3 py-4 flex items-center gap-2">
                <span className="text-lg flex-shrink-0">{slot.emoji}</span>
                <p className="text-sm font-bold text-ink leading-tight">{franjas[slot.key]}</p>
              </div>

              {weekDays.map(day => {
                const dateKey = format(day, 'yyyy-MM-dd')
                const cellKey = `${dateKey}:${slot.key}`
                const meal = mealsByCell.get(cellKey)
                const todayColumn = isSameDay(day, today)

                return (
                  <div
                    key={cellKey}
                    style={{ minHeight: cellMinHeight }}
                    className={`border-r last:border-r-0 border-surface ${
                      todayColumn ? 'bg-hoy/40' : 'bg-white'
                    }`}
                  >
                    {meal ? (
                      <button
                        type="button"
                        onClick={() => onEdit(meal)}
                        className="group h-full w-full p-1.5 text-left"
                      >
                        {/* **Sin el nombre de la franja dentro** (27-12-2026): la fila ya lo dice a la
                            izquierda, y repetido en cada celda («🍽️ COMIDA» siete veces) se llevaba la
                            primera línea, que es la del plato. El plato tiene el ancho entero de la celda
                            (~80 px a 1440): el lápiz sale al pasar el ratón o con el foco, en la esquina. */}
                        <div className="relative h-full rounded-xl border border-line bg-white/90 px-2 py-1.5 shadow-sm transition-colors group-hover:border-primary-strong group-hover:bg-white">
                          <Pencil size={12} aria-hidden className="absolute right-2 top-2 text-primary-strong opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                          <p className="text-sm font-semibold text-ink leading-snug break-words hyphens-auto">
                            {/* Para quien escucha, la franja sigue delante: la fila no se oye. */}
                            <span className="sr-only">{franjas[slot.key]}: </span>
                            {meal.name}
                          </p>
                          {mealCourses(meal).slice(1).map(plato => (
                            <p key={plato} className="mt-0.5 text-xs text-ink leading-snug break-words hyphens-auto">
                              {plato}
                            </p>
                          ))}
                          {meal.notes && (
                            <p className="mt-1 text-xs text-muted leading-snug">
                              {meal.notes}
                            </p>
                          )}
                        </div>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onCreate(dateKey, slot.key)}
                        className="group flex h-full w-full items-center justify-center p-2"
                        aria-label={t.anadirPara(franjas[slot.key], format(day, formatos.diaCorto, { locale }))}
                      >
                        {/* **Solo el día de hoy enseña el «Añadir»**; los otros
                            seis dejan la celda en blanco hasta que el ratón pasa
                            por encima. Una semana vacía pintaba **35 llamadas a
                            la acción idénticas**, que son cero llamadas a la
                            acción: ninguna dice por dónde empezar y entre todas
                            tapan la rejilla, que es lo que se viene a leer. La
                            celda sigue siendo un botón entero y con su nombre,
                            así que no se pierde nada; solo deja de gritar.

                            Esto es de `lg:` para arriba y solo ahí: por debajo
                            manda `WeekList`, que es una lista y no una rejilla,
                            y donde no hay ratón que pase por encima. */}
                        <div
                          className={`flex w-full items-center justify-center rounded-2xl border border-dashed text-muted transition-colors group-hover:border-primary-strong group-hover:bg-primary-tint group-hover:text-primary-strong group-focus-visible:border-primary-strong group-focus-visible:text-primary-strong ${
                            todayColumn ? 'border-line-strong' : 'border-transparent group-hover:border-primary-strong'
                          }`}
                          style={{ minHeight: cellMinHeight - 32 }}
                        >
                          <div className={`flex flex-col items-center gap-1 transition-opacity ${todayColumn ? '' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'}`}>
                            <Plus size={14} strokeWidth={2.5} />
                            <span className="text-[11px] font-bold uppercase tracking-widest">{t.anadir}</span>
                          </div>
                        </div>
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </Card>
  )
}
