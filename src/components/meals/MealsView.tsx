'use client'

import { Plus, ChevronLeft, ChevronRight } from 'lucide-react'
import { MealSheet } from './MealSheet'
import { CopyMealSheet } from './CopyMealSheet'
import { MealRow } from './MealRow'
import { WeekGrid } from './WeekGrid'
import { WeekList } from './WeekList'
import { WeekMenuList } from './WeekMenuList'
import { useMealsState } from './useMealsState'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { ViewHeader } from '@/components/ui/ViewHeader'
import { useT } from '@/lib/i18n/contexto'

export function MealsView() {
  const s = useMealsState()
  const t = useT().comidas.vista

  const sharedSheet = (
    <>
      <MealSheet
        key={s.sheetKey}
        open={s.sheetOpen}
        mode={s.sheetMode}
        initial={s.editingMeal}
        defaultDate={s.sheetDate}
        defaultSlot={s.sheetSlot}
        slots={s.mealSlots}
        occupiedSlots={s.occupiedSlots}
        historial={s.historialPlatos}
        onClose={() => s.setSheetOpen(false)}
        onCreate={s.createMeal}
        onUpdate={s.updateMeal}
        onDelete={s.deleteMeal}
      />
      <CopyMealSheet
        key={s.copySheetKey}
        open={s.copySheetOpen}
        sourceDate={s.copySourceDate}
        sourceMeals={s.copySourceMeals}
        onClose={() => s.setCopySheetOpen(false)}
        onCopy={s.copyMealDay}
      />
    </>
  )

  return (
    <>
      {/* ── Mobile layout ───────────────────────────────────────────── */}
      <div className="lg:hidden max-w-lg mx-auto px-4 py-6 space-y-5">
        {/* Sin buscador: el menú es de esta semana y cabe entero en la
            pantalla, así que no hay nada que buscar. La fila es la misma que la
            de Listas, Tareas y Documentos. */}
        <ViewHeader resumen={t.resumen} onAdd={() => s.openCreate()} addLabel={t.anadirComida} />

        <div className="flex gap-2 bg-surface p-1 rounded-2xl">
          {(['today', 'week'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => s.setViewMode(tab)}
              className={`flex-1 min-h-11 rounded-xl text-sm font-bold transition-colors ${s.viewMode === tab ? 'bg-white text-ink shadow-sm' : 'text-muted'}`}
            >
              {tab === 'today' ? t.hoy : t.estaSemana}
            </button>
          ))}
        </div>

        {s.viewMode === 'today' && (
          <div>
            {s.todayMeals.length === 0 ? (
              <Card padded={false}>
                {/* El `EmptyState` de siempre y no un vacío escrito aquí. Sin la
                    línea que explicaba la pantalla ("Planifica las comidas de
                    hoy"), como el resto desde el 09-09-2026: lo que queda es el
                    botón, que sí hace algo. */}
                <EmptyState
                  emoji="🍽️"
                  title={t.sinMenuHoy}
                  action={
                    <button
                      onClick={() => s.openCreate()}
                      className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-primary-strong hover:bg-primary-tint"
                    >
                      {t.anadirComidaDeHoy}
                    </button>
                  }
                />
              </Card>
            ) : (
              <Card padded={false}>
                <ul className="divide-y divide-hairline">
                  {s.sortedTodayMeals.map(meal => (
                    <MealRow key={meal.id} meal={meal} onEdit={s.openEdit} />
                  ))}
                </ul>
              </Card>
            )}
          </div>
        )}

        {s.viewMode === 'week' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-widest text-muted">{t.vistaSemanal}</p>
                <p aria-live="polite" className="text-sm text-muted mt-0.5">{s.mobileWeek.label}</p>
              </div>
              {/* Pasar de semana. «Volver a hoy» solo sale cuando se está en otra:
                  en la de hoy no hay adónde volver y sería un botón que no hace nada. */}
              <div className="flex flex-shrink-0 items-center gap-1">
                {!s.mobileWeek.isCurrent && (
                  <button
                    onClick={() => s.setMobileWeekOffset(0)}
                    className="min-h-11 rounded-xl px-3 text-xs font-bold text-primary-strong hover:bg-primary-tint"
                  >
                    {t.volverAHoy}
                  </button>
                )}
                <button
                  onClick={() => s.setMobileWeekOffset(o => o - 1)}
                  aria-label={t.semanaAnterior}
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-surface hover:text-ink"
                >
                  <ChevronLeft size={18} strokeWidth={2} />
                </button>
                <button
                  onClick={() => s.setMobileWeekOffset(o => o + 1)}
                  aria-label={t.semanaSiguiente}
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-surface hover:text-ink"
                >
                  <ChevronRight size={18} strokeWidth={2} />
                </button>
              </div>
            </div>
            <WeekList
              weekDays={s.mobileWeek.days}
              slots={s.slots}
              mealsByCell={s.mealsByCell}
              onCreate={s.openCreate}
              onEdit={s.openEdit}
              onCopyDay={s.openCopyDay}
              hasMealsForDate={s.hasMealsForDate}
            />
          </div>
        )}
      </div>

      {/* ── Desktop layout ──────────────────────────────────────────── */}
      <div className="hidden lg:block px-10 py-6 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-muted">{s.desktopWeek.label}</p>
          </div>

          <div className="flex items-center gap-3">
            {/* «Hoy», como en el calendario: solo sale estando en otra semana (en la de hoy no hay adónde volver y
                sería un botón que no hace nada). Va **a la izquierda** de las flechas para que estas no se muevan
                cuando aparece. */}
            {!s.desktopWeek.isCurrent && (
              <button
                onClick={() => s.setDesktopWeekOffset(0)}
                className="min-h-11 rounded-xl px-3 text-xs font-bold text-primary-strong hover:bg-primary-tint"
              >
                {t.hoy}
              </button>
            )}
            {/* Pasar de semana, de siete en siete días desde hoy */}
            <div className="flex items-center gap-1 bg-surface rounded-2xl p-1">
              <button
                onClick={() => s.setDesktopWeekOffset(o => o - 1)}
                aria-label={t.semanaAnterior}
                className="w-8 h-8 flex items-center justify-center rounded-xl text-muted hover:bg-white hover:text-ink transition-colors"
              >
                <ChevronLeft size={16} strokeWidth={2} />
              </button>
              <button
                onClick={() => s.setDesktopWeekOffset(o => o + 1)}
                aria-label={t.semanaSiguiente}
                className="w-8 h-8 flex items-center justify-center rounded-xl text-muted hover:bg-white hover:text-ink transition-colors"
              >
                <ChevronRight size={16} strokeWidth={2} />
              </button>
            </div>

            {/* El mismo `+` redondo que `ViewHeader` pone en Listas, Tareas,
                Notas y Documentos, y que esta misma pantalla ya usa en móvil.
                Era el único botón de alta de la app con la palabra escrita al
                lado, y por eso el escritorio de Comidas se leía distinto del
                resto sin que hubiera ninguna razón: aquí no cabe `ViewHeader`
                entero —la cabecera lleva el paso de semana—, pero el botón sí
                es el mismo. */}
            <button
              onClick={() => s.openCreate()}
              aria-label={t.anadirComida}
              className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-primary-strong text-white shadow-md transition-colors hover:bg-primary-deep"
            >
              <Plus size={20} />
            </button>
          </div>
        </div>

        {/* La rejilla y, **a su derecha desde 1440 px** (debajo de ella, en dos columnas, por debajo: la rejilla pide
            700 px), el menú como listado con los platos enteros (24-12-2026). */}
        <div className="space-y-6 min-[1440px]:grid min-[1440px]:grid-cols-[minmax(0,1fr)_20rem] min-[1440px]:items-start min-[1440px]:gap-6 min-[1440px]:space-y-0">
          <WeekGrid
            weekDays={s.desktopWeek.days}
            slots={s.slots}
            mealsByCell={s.mealsByCell}
            onCreate={s.openCreate}
            onEdit={s.openEdit}
            onCopyDay={s.openCopyDay}
            hasMealsForDate={s.hasMealsForDate}
            cellMinHeight={96}
          />
          <WeekMenuList
            weekDays={s.desktopWeek.days}
            slots={s.slots}
            mealsByCell={s.mealsByCell}
            onEdit={s.openEdit}
          />
        </div>
      </div>

      {sharedSheet}
    </>
  )
}
