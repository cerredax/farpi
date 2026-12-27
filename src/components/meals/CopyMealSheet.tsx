'use client'

import { useMemo } from 'react'
import { Copy, Repeat } from 'lucide-react'
import { format } from 'date-fns'
import type { Locale } from 'date-fns'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { Field } from '@/components/ui/Field'
import { SheetFooter } from '@/components/ui/SheetFooter'
import { MEAL_SLOT_META } from '@/lib/constants'
import { getLocalDateString, parseLocalDate } from '@/lib/date-utils'
import { loQueSustituyeLaCopia, mealCourses } from '@/lib/meal-slots'
import { useSheetForm } from '@/hooks/useSheetForm'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import type { MealPlan } from '@/types'

interface CopyMealSheetProps {
  open: boolean
  sourceDate: string | null
  sourceMeals: MealPlan[]
  /** Todas las comidas, para decir qué hay ya en los días de destino. */
  comidas: MealPlan[]
  onClose: () => void
  onCopy: (sourceDate: string, targetDate: string, repeatUntil?: string) => Promise<boolean>
}

function getNextDate(date: string): string {
  const d = parseLocalDate(date)
  d.setDate(d.getDate() + 1)
  return getLocalDateString(d)
}

function formatDateLabel(date: string | null, patron: string, locale: Locale): string {
  if (!date) return ''
  return format(parseLocalDate(date), patron, { locale })
}

export function CopyMealSheet({ open, sourceDate, sourceMeals, comidas, onClose, onCopy }: CopyMealSheetProps) {
  const diccionario = useT()
  const t = diccionario.comidas.copiarSheet
  const locale = localeDeFechas(useIdioma())
  const defaultTargetDate = sourceDate ? getNextDate(sourceDate) : getLocalDateString()
  const { draft, patch, submitHandler, guardando } = useSheetForm({
    open,
    initialDraft: () => ({ targetDate: defaultTargetDate, repeatEveryDay: false, repeatUntil: defaultTargetDate }),
    autoFocus: false,
  })
  const { targetDate, repeatEveryDay, repeatUntil } = draft

  const sortedMeals = useMemo(
    () => [...sourceMeals].sort((a, b) => MEAL_SLOT_META[a.slot].order - MEAL_SLOT_META[b.slot].order),
    [sourceMeals],
  )

  const hasMeals = sortedMeals.length > 0
  const invalidRepeatRange = repeatEveryDay && repeatUntil < targetDate
  const disabled = !sourceDate || !targetDate || !hasMeals || invalidRepeatRange

  // Qué se pierde: copiar sustituye el día entero de destino.
  const sustituye = sourceDate && targetDate && !invalidRepeatRange
    ? loQueSustituyeLaCopia(comidas, sourceDate, targetDate, repeatEveryDay ? repeatUntil : undefined)
    : null
  const franjasEscritas = (franjas: MealPlan['slot'][]) => {
    const nombres = franjas.map(f => diccionario.comun.franjas[f])
    return nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} ${t.y} ${nombres.at(-1)}` : nombres[0]
  }
  const avisoDeSustitucion = !sustituye ? t.seSustituira
    : repeatEveryDay ? t.enDias(sustituye.dias, sustituye.ocupados.length)
    : sustituye.ocupados.length > 0
      ? t.seSustituyen(formatDateLabel(sustituye.ocupados[0].fecha, t.formatoDia, locale), franjasEscritas(sustituye.ocupados[0].franjas))
      : t.diaLibre
  const pierdeAlgo = !!sustituye && sustituye.ocupados.length > 0

  const handleSubmit = submitHandler(() => {
    if (disabled || !sourceDate) return false
    return onCopy(sourceDate, targetDate, repeatEveryDay ? repeatUntil : undefined)
  }, onClose)

  const footer = (
    <SheetFooter
      form="copy-meal-form"
      submitLabel={repeatEveryDay ? t.copiarYRepetir : t.copiarMenu}
      disabled={disabled || guardando}
    />
  )

  return (
    <BottomSheet open={open} title={t.titulo} onClose={onClose} footer={footer}>
      <form id="copy-meal-form" onSubmit={handleSubmit} className="px-5 pt-1 pb-4 space-y-5">
        <div className="rounded-2xl border border-line bg-warm p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-white text-primary shadow-sm">
              <Copy size={17} strokeWidth={2.4} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black uppercase tracking-widest text-muted">{t.menuOrigen}</p>
              <p className="text-sm font-bold text-ink capitalize">{formatDateLabel(sourceDate, diccionario.comidas.formatos.diaDeLaSemana, locale)}</p>
              {!hasMeals && (
                <p className="mt-1 text-xs font-semibold text-accent-strong">
                  {t.sinComidas}
                </p>
              )}
            </div>
          </div>

          {hasMeals && (
            <div className="mt-3 space-y-2">
              {sortedMeals.map(meal => {
                const meta = MEAL_SLOT_META[meal.slot]
                return (
                  <div key={meal.id} className="flex items-center gap-2 rounded-2xl bg-white/80 px-3 py-2">
                    <span className="text-base">{meta.emoji}</span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{diccionario.comun.franjas[meal.slot]}</p>
                      <p className="truncate text-sm font-semibold text-ink">{mealCourses(meal).join(' · ')}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <Field label={t.copiarAlDia} htmlFor="copy-target">
          <input
            id="copy-target"
            type="date"
            value={targetDate}
            onChange={e => {
              patch({ targetDate: e.target.value,
                ...(!repeatEveryDay || repeatUntil < e.target.value ? { repeatUntil: e.target.value } : {}) })
            }}
            required
            className="field-input"
          />
          </Field>


        <label className="flex items-start gap-3 rounded-2xl border border-line bg-canvas px-3 py-3">
          <input
            type="checkbox"
            checked={repeatEveryDay}
            onChange={e => patch({ repeatEveryDay: e.target.checked })}
            className="mt-1 h-4 w-4 accent-primary"
          />
          <span className="flex-1">
            <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <Repeat size={14} />
              {t.repetirCadaDia}
            </span>
            <span className="mt-0.5 block text-xs text-muted">
              {t.ideal}
            </span>
          </span>
        </label>

        {repeatEveryDay && (
          <Field label={t.fechaFin} htmlFor="copy-until">
            <input
              id="copy-until"
              type="date"
              value={repeatUntil}
              min={targetDate}
              onChange={e => patch({ repeatUntil: e.target.value })}
              required
              className="field-input"
            />
            {invalidRepeatRange && (
              <p className="text-[11px] font-semibold text-danger-strong">
                {t.fechaFinAnterior}
              </p>
            )}
          </Field>
        )}
        {/* Lo que se va a perder, al final y antes de pulsar (resume el día o el tramo elegido): con algo
            que se sustituye, en el color de aviso. */}
        <p data-aviso-de-copia={pierdeAlgo ? 'sustituye' : 'libre'} className={`text-xs ${pierdeAlgo ? 'rounded-xl bg-sand/20 px-3 py-2 font-semibold text-sand-strong' : 'text-muted'}`}>
          {avisoDeSustitucion}
        </p>
      </form>
    </BottomSheet>
  )
}
