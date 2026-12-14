'use client'

import { useRef, useState } from 'react'
import { format } from 'date-fns'
import { ANOS_DE_CUMPLE } from '@/lib/constants'
import { extractDate, extractTime, parseLocalDate } from '@/lib/date-utils'
import { buildWeeklyDates, joinWeekdayNames, maxWeeklyEndDate, weekdayOf } from '@/lib/recurrence'
import { antelacionDelAviso, daysBetween, eventTitleOr, isRangeKind } from '@/lib/events'
import { validateEventDraft } from '@/lib/validators'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { useSheetDelete, useSheetForm } from '@/hooks/useSheetForm'
import type { Event, EventDraft } from '@/types'

export type EventSheetMode = 'create' | 'edit'
export type EventRecurrence = 'none' | 'weekly' | 'yearly'

interface Params {
  open: boolean
  mode: EventSheetMode
  initial?: Event | null
  defaultDate?: Date
  defaultTime?: string
  onClose: () => void
  onCreate: (draft: EventDraft) => Promise<Event | boolean | null>
  onCreateSeries?: (draft: EventDraft, weekdays: number[], endDate: string, everyWeeks?: number) => Promise<Event[] | boolean>
  onCreateYearlySeries?: (draft: EventDraft, endYear: number) => Promise<Event[] | boolean>
  onUpdate: (id: string, draft: EventDraft) => Promise<boolean>
  onDelete: (id: string) => void
  /**
   * Qué se está apuntando, cuando ya se sabe por dónde se ha entrado: el `+` de
   * Cumpleaños abre este mismo sheet, pero ahí no hay nada que elegir. Sin él
   * se abre en "Un plan", que es lo que abre el calendario.
   */
  defaultKind?: EventDraft['kind']
}

/**
 * El borrador con el que abre el sheet: vacío al crear, y relleno con el evento
 * al editar.
 *
 * Se exporta para poder probarla: aquí vivía un fallo que la suite no podía ver
 * porque **el mock y Supabase guardan la fecha de distinta forma**. El mock
 * escribe la hora de pared tal cual (`2026-08-17T00:00:00`) y Supabase, que usa
 * `timestamptz`, devuelve el instante en UTC (`2026-08-16T22:00:00+00:00`). Con
 * lo primero, cortar la cadena por el día funciona; con lo segundo, en España en
 * verano devuelve el día anterior. De ahí que las fechas se lean siempre con
 * `extractDate` y nunca cortando, que es lo que avisa `date-utils.ts`.
 */
export function initDraft(
  mode: EventSheetMode,
  initial: Event | null | undefined,
  defaultDate: Date | undefined,
  defaultTime?: string,
  defaultKind?: EventDraft['kind'],
): EventDraft {
  if (mode === 'edit' && initial) {
    return {
      title: initial.title,
      description: initial.description ?? '',
      date: extractDate(initial.start_at),
      all_day: initial.all_day,
      start_time: initial.all_day ? '' : extractTime(initial.start_at),
      end_time: initial.end_at && !initial.all_day ? extractTime(initial.end_at) : '',
      child_id: initial.child_id,
      member_id: initial.member_id,
      kind: initial.kind,
      end_date: isRangeKind(initial.kind) && initial.end_at ? extractDate(initial.end_at) : '',
      birth_year: initial.birth_year ? String(initial.birth_year) : '',
      remind_before_minutes: initial.remind_before_minutes ?? null,
    }
  }
  /**
   * `defaultTime` es la franja que se ha pulsado en el eje de horas (vista Día o
   * Semana): el hueco vacío ya dice a qué hora, así que el formulario abre con
   * ella puesta en vez de pedirla otra vez. Desde el resto de sitios —el `+` de
   * la cabecera, la agenda, la rejilla del mes— no llega ninguna y la hora sigue
   * vacía, que ahí nadie ha señalado ninguna.
   */
  // Lo que el tipo arrastra consigo es lo mismo que aplica el selector de "Qué
  // es" al cambiarlo: días completos para los de rango y para un cumpleaños,
  // porque nadie cumple de seis a ocho.
  const kind = defaultKind ?? 'evento'
  const date = format(defaultDate ?? new Date(), 'yyyy-MM-dd')
  return {
    title: '', description: '', date,
    all_day: isRangeKind(kind) || kind === 'cumple',
    start_time: defaultTime ?? '', end_time: '', child_id: null, member_id: null,
    kind, end_date: isRangeKind(kind) ? date : '', birth_year: '',
    remind_before_minutes: null,
  }
}

/**
 * Todo el estado del sheet de eventos: el borrador, la recurrencia y las
 * cuentas que salen de ella (cuántos eventos, qué falla, qué pone el botón).
 *
 * Vive aparte porque el sheet hace tres cosas en una: un plan suelto, unas
 * vacaciones de varios días y dos tipos de serie. Con todo junto, el archivo
 * pasaba de 480 líneas y no se sabía qué estado servía a qué formulario.
 */
export function useEventSheet({
  open, mode, initial, defaultDate, defaultTime, defaultKind,
  onClose, onCreate, onCreateSeries, onCreateYearlySeries, onUpdate, onDelete,
}: Params) {
  const tc = useT().calendario
  const t = tc.evento
  const locale = localeDeFechas(useIdioma())
  const { draft, patch, formError, firstFieldRef, submitHandler, guardando } = useSheetForm<EventDraft>({
    open,
    initialDraft: () => initDraft(mode, initial, defaultDate, defaultTime, defaultKind),
    validate: validateEventDraft,
    autoFocus: mode === 'create',
  })
  const { confirming: confirmDelete, handleDelete } = useSheetDelete({ initial, onDelete, onClose })

  const [seriesDeleteOpen, setSeriesDeleteOpen] = useState(false)
  const [recurrence, setRecurrence] = useState<EventRecurrence>('none')
  const [recurrenceWeekdays, setRecurrenceWeekdays] = useState<number[]>([])
  const [recurrenceEnd, setRecurrenceEnd] = useState('')
  // Cada cuántas semanas: 1 = todas, 2 = una sí y una no.
  const [recurrenceEvery, setRecurrenceEvery] = useState(1)
  const [recurrenceEndYear, setRecurrenceEndYear] = useState<number>(() => new Date().getFullYear() + 5)
  // Si nadie ha tocado los días a mano, cambiar la fecha los mueve con ella.
  const weekdaysTouchedRef = useRef(false)
  const [abiertoAntes, setAbiertoAntes] = useState(open)
  if (open !== abiertoAntes) {
    setAbiertoAntes(open)
    if (open) {
      setRecurrence('none')
      setRecurrenceWeekdays([])
      setRecurrenceEnd('')
      setRecurrenceEvery(1)
      setRecurrenceEndYear(new Date().getFullYear() + 5)
      setSeriesDeleteOpen(false)
    }
  }

  const esVacaciones = draft.kind === 'vacaciones'
  const esDescanso = draft.kind === 'descanso'
  const esFestivo = draft.kind === 'festivo'
  const esCumple  = draft.kind === 'cumple'
  // Los tres ocupan días completos y piden día final; un plan no.
  const esDeRango = isRangeKind(draft.kind)
  const diasVacaciones = esDeRango ? daysBetween(draft.date, draft.end_date) : 0

  function handleDateChange(newDate: string) {
    patch({ date: newDate })
    if (recurrence === 'weekly' && !weekdaysTouchedRef.current) {
      setRecurrenceWeekdays([weekdayOf(newDate)])
    }
  }

  function setNone()   { setRecurrence('none') }
  function setYearly() { setRecurrence('yearly') }
  function setWeekly() {
    weekdaysTouchedRef.current = false
    setRecurrenceWeekdays([weekdayOf(draft.date)])
    setRecurrence('weekly')
  }

  function toggleWeekday(day: number) {
    weekdaysTouchedRef.current = true
    setRecurrenceWeekdays(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day])
  }

  // ── Serie semanal ───────────────────────────────────────────────────────────
  // **La fecha de fin es opcional.** Cada ocurrencia es una fila, así que «sin
  // fin» no puede ser infinito: son las 52 semanas del tope, que es lo que se
  // apunta si se deja en blanco y lo que el formulario dice que va a pasar.
  const finEfectivo = recurrenceEnd || maxWeeklyEndDate(draft.date)
  const sinFin = !recurrenceEnd
  const seriesCount = recurrence === 'weekly'
    ? buildWeeklyDates(draft.date, finEfectivo, recurrenceWeekdays, recurrenceEvery).length
    : 0

  const seriesError: string | null = recurrence === 'weekly' ? (() => {
    if (recurrenceWeekdays.length === 0) return t.errores.algunDia
    if (recurrenceEnd && recurrenceEnd < draft.date) return t.errores.finAntesDelInicio
    if (recurrenceEnd > maxWeeklyEndDate(draft.date)) return t.errores.maximo52Semanas
    if (seriesCount === 0) return t.errores.ningunEvento
    return null
  })() : null

  // ── Serie anual ─────────────────────────────────────────────────────────────
  const startYear = parseInt(draft.date.slice(0, 4), 10)
  const yearlyCount = recurrence === 'yearly' ? recurrenceEndYear - startYear + 1 : 0
  const yearlyError: string | null = recurrence === 'yearly'
    ? (recurrenceEndYear < startYear ? t.errores.anoFinal : null)
    : null

  const vacacionesError = esDeRango && draft.end_date && draft.end_date < draft.date
    ? t.errores.ultimoDia
    : null

  // Si se indicó una hora de fin o un aviso, la validación sigue pidiendo
  // la hora de inicio. Una medianoche escrita también cuenta como hora.
  const guardarSinHora = draft.kind === 'evento' && !draft.all_day &&
    !draft.start_time && !draft.end_time && antelacionDelAviso(draft) === null

  const handleSubmit = submitHandler(async valid => {
    // Lo que se guarda lleva título siempre, lo haya escrito alguien o no.
    const conTitulo = {
      ...valid,
      title: eventTitleOr(valid.kind, valid.title),
      all_day: valid.all_day || guardarSinHora,
    }
    if (mode === 'edit') {
      return initial ? onUpdate(initial.id, conTitulo) : false
    }
    // Un cumpleaños se repite todos los años por definición: el tipo manda
    // sobre el selector de recurrencia, que ni siquiera se enseña. Igual que
    // "vacaciones" manda que sean días completos.
    if (esCumple) {
      const creados = await onCreateYearlySeries?.(conTitulo, startYear + ANOS_DE_CUMPLE)
      return Array.isArray(creados) ? creados.length > 0 : creados === true
    } else if (recurrence === 'weekly') {
      if (seriesError) return false
      const creados = await onCreateSeries?.(conTitulo, recurrenceWeekdays, finEfectivo, recurrenceEvery)
      return Array.isArray(creados) ? creados.length > 0 : creados === true
    } else if (recurrence === 'yearly') {
      if (yearlyError) return false
      const creados = await onCreateYearlySeries?.(conTitulo, recurrenceEndYear)
      return Array.isArray(creados) ? creados.length > 0 : creados === true
    } else {
      return !!await onCreate(conTitulo)
    }
  }, onClose)

  // En los de rango el título es opcional y se rellena solo con el nombre del
  // tipo. Lo usa la etiqueta del campo, que lo dice ahí mismo.
  const tituloOpcional = esDeRango

  // **El título ya no frena el botón**: lo comprueba `validateEventDraft`, y el
  // mensaje sale al pulsar. Un botón apagado sin explicación deja mirando el
  // formulario a ver qué falta; los tres errores de serie sí siguen aquí porque
  // esos ya se cuentan en su sitio, en rojo y debajo del campo que los provoca.
  const canSubmit = seriesError === null && yearlyError === null && vacacionesError === null

  // El botón dice cuántas cosas va a crear: pulsar "Apuntar" y que aparezcan
  // cuarenta es una sorpresa que nadie quiere. Y lo dice en días, que es la
  // unidad que ya usaban las vacaciones: una serie no son "12 eventos", son los
  // 12 días en los que eso pasa.
  const submitLabel = mode === 'edit'
    ? t.guardarCambios
    : esCumple
    ? t.apuntarCumpleanos
    : esDeRango
      ? (diasVacaciones > 0
          ? t.apuntarDias(diasVacaciones)
          : esVacaciones ? t.apuntarVacaciones : esDescanso ? t.apuntarDescanso : t.apuntarFestivo)
      : recurrence === 'weekly' && seriesCount > 0
        ? t.apuntarDias(seriesCount)
        : recurrence === 'yearly' && yearlyCount > 0
          ? t.apuntarDias(yearlyCount)
          : t.apuntar

  const previewReady = recurrence === 'weekly' && recurrenceWeekdays.length > 0 && seriesCount > 0

  return {
    draft, patch, formError, firstFieldRef, handleSubmit, guardarSinHora,
    confirmDelete, handleDelete,
    seriesDeleteOpen, setSeriesDeleteOpen,
    esVacaciones, esDescanso, esFestivo, esCumple, esDeRango, tituloOpcional,
    recurrence, setNone, setWeekly, setYearly,
    recurrenceWeekdays, toggleWeekday,
    recurrenceEnd, setRecurrenceEnd,
    recurrenceEvery, setRecurrenceEvery, sinFin,
    recurrenceEndYear, setRecurrenceEndYear,
    handleDateChange,
    seriesCount, seriesError, startYear, yearlyCount, yearlyError, vacacionesError,
    canSubmit: canSubmit && !guardando, submitLabel,
    previewReady,
    previewDaysText: joinWeekdayNames(recurrenceWeekdays, tc.semana),
    previewEndText: format(parseLocalDate(finEfectivo), tc.formatos.diaYMes, { locale }),
    maxEnd: maxWeeklyEndDate(draft.date),
  }
}
