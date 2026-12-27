'use client'

import { Bell, CalendarDays } from 'lucide-react'
import { format } from 'date-fns'
import { useEffect, useId } from 'react'
import { AssigneePicker } from '@/components/ui/AssigneePicker'
import { BotonMicrofono, ErrorDeDictado } from '@/components/ui/BotonMicrofono'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { DeleteButton } from '@/components/ui/DeleteButton'
import { Field } from '@/components/ui/Field'
import { SheetFooter } from '@/components/ui/SheetFooter'
import { useDictado } from '@/hooks/useDictado'
import { buildAssignees } from '@/lib/assignees'
import { ANTELACIONES_DE_AVISO } from '@/lib/constants'
import { entenderEvento } from '@/lib/dictado'
import { isRangeKind } from '@/lib/events'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { parseLocalDate } from '@/lib/date-utils'
import type { Event, Child, EventDraft, FamilyMember } from '@/types'
import { EventRecurrenceFields } from './EventRecurrenceFields'
import { EventSeriesDelete } from './EventSeriesDelete'
import { useEventSheet, type EventSheetMode } from './useEventSheet'

interface EventSheetProps {
  open: boolean
  mode: EventSheetMode
  initial?: Event | null
  defaultDate?: Date
  /** La hora de la franja pulsada en el eje, si se ha llegado desde ahí. */
  defaultTime?: string
  kids: Child[]
  members: FamilyMember[]
  onClose: () => void
  onCreate: (draft: EventDraft) => Promise<Event | boolean | null>
  onCreateSeries?: (draft: EventDraft, weekdays: number[], endDate: string, everyWeeks?: number) => Promise<Event[] | boolean>
  onCreateYearlySeries?: (draft: EventDraft, endYear: number) => Promise<Event[] | boolean>
  onUpdate: (id: string, draft: EventDraft) => Promise<boolean>
  onDelete: (id: string) => void
  onDeleteSeries?: (groupId: string) => void
  /**
   * Qué se está apuntando cuando la pantalla ya lo sabe. Con él, el selector de
   * "Qué es" no se enseña: quien pulsa el `+` de Cumpleaños no está eligiendo
   * entre cinco tipos, ya ha elegido al entrar ahí.
   */
  defaultKind?: EventDraft['kind']
  /**
   * Apuntar **una tarea** desde el calendario (27-12-2026): con él, «Qué es» ofrece «Una tarea», que
   * cierra este formulario y abre el de Tareas con el día y el título que ya hubiera escritos. Una
   * tarea no es un evento (vence, no ocurre a una hora), así que no se guarda desde aquí.
   */
  onCrearTarea?: (propuesta: { due_date: string; title: string }) => void
}

/**
 * El formulario de un evento, que en realidad son tres: un plan suelto, unas
 * vacaciones de varios días y una serie. El estado y las cuentas viven en
 * `useEventSheet`; aquí queda lo que se ve.
 */
export function EventSheet({
  open, mode, initial, defaultDate, defaultTime, defaultKind, kids, members,
  onClose, onCreate, onCreateSeries, onCreateYearlySeries, onUpdate, onDelete, onDeleteSeries, onCrearTarea,
}: EventSheetProps) {
  // El ref sale del objeto: dentro, cualquier `s.loQueSea` se lee como acceder
  // a un ref durante el render y el linter lo para, con razón.
  const tt = useT()
  const tc = tt.calendario
  const t = tc.evento
  const idAyudaHora = useId()
  const locale = localeDeFechas(useIdioma())
  const { firstFieldRef, ...s } = useEventSheet({
    open, mode, initial, defaultDate, defaultTime, defaultKind,
    onClose, onCreate, onCreateSeries, onCreateYearlySeries, onUpdate, onDelete,
  })

  // Dictar un plan: «dentista mañana a las cinco de la tarde» rellena el título, el
  // día y la hora. **No guarda**: deja el formulario puesto para que se revise, y lo
  // que no se entendió no se toca. Solo para un plan, no para vacaciones o cumples.
  const dictado = useDictado(texto => {
    const personas = buildAssignees(members, kids, tt.comun.familia)
      .filter(a => a.key !== 'familia')
      .map(a => ({ nombre: a.name, child_id: a.child_id, member_id: a.member_id }))
    const e = entenderEvento(texto, new Date(), personas)
    if (e.fecha) s.handleDateChange(e.fecha)
    s.patch({
      title: e.titulo || texto,
      ...(e.hora ? { start_time: e.hora, all_day: false } : {}),
      ...(e.persona ?? {}),
    })
  })

  // El sheet cerrado sigue montado: sin esto el micrófono se quedaba abierto, con su
  // piloto encendido, hasta que acabara solo, y lo dictado caía en un formulario que ya
  // nadie miraba.
  const { cancelar: cancelarDictado } = dictado
  useEffect(() => {
    if (!open) cancelarDictado()
  }, [open, cancelarDictado])

  // El aviso solo lo admite un plan con hora: ahí vive su campana (ver la fila de la hora).
  const conAviso = s.draft.kind === 'evento' && !s.draft.all_day

  const esSerie = mode === 'edit' && !!initial?.recurrence_group_id && !!onDeleteSeries

  const headerActions = mode !== 'edit' ? undefined : esSerie ? (
    <button
      type="button"
      onClick={() => s.setSeriesDeleteOpen(v => !v)}
      className={`flex min-h-11 items-center gap-1.5 px-3 rounded-full text-xs font-semibold transition-colors ${
        s.seriesDeleteOpen ? 'bg-danger-strong text-white' : 'text-danger-strong hover:bg-danger-soft'
      }`}
    >
      {t.eliminar}
    </button>
  ) : (
    <DeleteButton variant="header" confirming={s.confirmDelete} onClick={s.handleDelete} idleLabel={t.eliminar} confirmLabel={t.confirmar} />
  )

  return (
    <BottomSheet
      open={open}
      title={
        mode !== 'create'
          ? t.editar
          // Con el tipo ya decidido, el título dice qué se está apuntando: el
          // sheet abre sin el selector, así que "Apuntar en el calendario" sería
          // lo único de la pantalla que no habla de cumpleaños.
          : defaultKind === 'cumple' ? t.apuntarCumple : t.apuntarEnElCalendario
      }
      onClose={onClose}
      headerActions={headerActions}
      footer={
        <SheetFooter
          form="event-form"
          submitLabel={s.submitLabel}
          disabled={!s.canSubmit}
          error={s.formError ?? s.vacacionesError}
        />
      }
    >
      <form id="event-form" onSubmit={s.handleSubmit} className="px-5 pt-1 pb-4 space-y-5">

        {/* **Para qué día se apunta, lo primero** (27-12-2026). El día elegido en el calendario llegaba
            al campo de la fecha, pero ese campo está debajo del título y la descripción: con el teclado
            abierto no se veía, y quien había tocado el martes no sabía si iba al martes o a hoy. Tocarlo
            lleva al campo, que sigue siendo donde se cambia. */}
        {mode === 'create' && s.draft.date && (
          <button
            type="button"
            data-fecha-destino
            onClick={() => {
              const campo = document.getElementById('event-date') as HTMLInputElement | null
              campo?.focus()
              campo?.scrollIntoView({ block: 'center', behavior: 'smooth' })
            }}
            aria-label={`${t.paraElDia(format(parseLocalDate(s.draft.date), t.formatoParaElDia, { locale }))}. ${t.cambiarDia}`}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-primary-tint px-3 text-left text-sm font-bold text-primary-strong"
          >
            <CalendarDays size={16} strokeWidth={2.4} aria-hidden className="flex-shrink-0" />
            <span className="min-w-0 flex-1">{t.paraElDia(format(parseLocalDate(s.draft.date), t.formatoParaElDia, { locale }))}</span>
            <span className="flex-shrink-0 text-xs font-semibold underline">{t.cambiarDia}</span>
          </button>
        )}

        {s.seriesDeleteOpen && initial?.recurrence_group_id && onDeleteSeries && (
          <EventSeriesDelete
            onDeleteOne={() => { onDelete(initial.id); onClose() }}
            onDeleteAll={() => { onDeleteSeries(initial.recurrence_group_id!); onClose() }}
            onCancel={() => s.setSeriesDeleteOpen(false)}
          />
        )}

        {/* Qué es se elige al crear y ya no se cambia: unas vacaciones y un plan
            de una tarde no son la misma cosa con otro nombre.

            **Desplegable y no botones** (26-08-2026). Eran cuatro botones en una
            rejilla de dos por dos, y con el cuarto ya ocupaban dos filas enteras
            del formulario para una decisión que se toma una vez y casi siempre
            es la de por defecto. Un desplegable ocupa una línea, y sobre todo
            aguanta el quinto y el sexto tipo sin volver a reordenar nada. */}
        {mode === 'create' && !defaultKind && (
          <Field label={t.queEs} htmlFor="event-kind">
            <select
              id="event-kind"
              value={s.draft.kind}
              onChange={e => {
                if (e.target.value === 'tarea') {
                  onCrearTarea?.({ due_date: s.draft.date, title: s.draft.title.trim() })
                  return
                }
                const valor = e.target.value as EventDraft['kind']
                s.patch({
                  kind: valor,
                  // Vacaciones, descansos y festivos son días completos por
                  // definición, y un cumpleaños también: nadie cumple de seis a ocho.
                  all_day: isRangeKind(valor) || valor === 'cumple' ? true : s.draft.all_day,
                  end_date: isRangeKind(valor) && !s.draft.end_date ? s.draft.date : s.draft.end_date,
                  // Un plan no lleva año de nacimiento: si se cambia de idea
                  // después de escribirlo, se va con el tipo.
                  birth_year: valor === 'cumple' ? s.draft.birth_year : '',
                  // Y tampoco un aviso: solo lo admite un plan con hora.
                  remind_before_minutes: valor === 'evento' ? s.draft.remind_before_minutes : null,
                })
              }}
              className="field-input"
            >
              <option value="evento">{t.tipos.evento}</option>
              <option value="vacaciones">{t.tipos.vacaciones}</option>
              <option value="descanso">{t.tipos.descanso}</option>
              <option value="festivo">{t.tipos.festivo}</option>
              <option value="cumple">{t.tipos.cumple}</option>
              {onCrearTarea && <option value="tarea">{t.tipos.tarea}</option>}
            </select>
          </Field>
        )}

        {/* En vacaciones y descansos el título sobra: el tipo ya dice lo que es,
            y el placeholder enseña con qué nombre se va a guardar. */}
        <Field label={s.esCumple ? t.deQuien : s.tituloOpcional ? t.tituloOpcional : t.titulo} htmlFor="event-title">
          {/* **El micro va en la fila del título**, a su derecha (24-12-2026): dictar rellena el título, el día y la
              hora, así que es de donde se empieza, y como botón suelto ocupaba una fila entera del formulario. */}
          <div className="flex gap-2">
            <input
              id="event-title"
              ref={firstFieldRef}
              type="text"
              value={s.draft.title}
              onChange={e => s.patch({ title: e.target.value })}
              placeholder={s.esVacaciones ? t.placeholders.vacaciones : s.esDescanso ? t.placeholders.descanso : s.esFestivo ? t.placeholders.festivo : s.esCumple ? t.placeholders.cumple : t.placeholders.evento}
              className="field-input min-w-0 flex-1"
            />
            {mode === 'create' && s.draft.kind === 'evento' && <BotonMicrofono dictado={dictado} />}
          </div>
          {mode === 'create' && s.draft.kind === 'evento' && <ErrorDeDictado dictado={dictado} />}
        </Field>

        <Field label={t.descripcion} htmlFor="event-description">
          <textarea id="event-description" value={s.draft.description} onChange={e => s.patch({ description: e.target.value })} placeholder={t.descripcionPlaceholder} rows={2} className="field-input resize-none" />
        </Field>

        {/* Fechas. En vacaciones o descansos son un rango de días; en un plan, uno con horas. */}
        {s.esDeRango ? (
          <div className="flex gap-3">
            <div className="flex-1">
              <Field label={t.desde} htmlFor="event-date">
                <input id="event-date" type="date" value={s.draft.date} onChange={e => s.handleDateChange(e.target.value)} className="field-input" />
              </Field>
            </div>
            <div className="flex-1">
              <Field label={t.hasta} htmlFor="event-end-date">
                <input id="event-end-date" type="date" value={s.draft.end_date} min={s.draft.date} onChange={e => s.patch({ end_date: e.target.value })} className="field-input" />
              </Field>
            </div>
          </div>
        ) : s.esCumple ? (
          /* Un cumpleaños es un día y, si se sabe, un año de nacimiento. No lleva hora ni
             "todo el día": nadie cumple de seis a ocho. El año es opcional a propósito —de la
             abuela se sabe, del amigo del cole normalmente no— y lo único que cambia es si Inicio
             puede decir la edad o solo el nombre. La etiqueta **no lo dice** desde el 24-12-2026
             («Año de nacimiento (opcional)» se partía en dos a 390 px): vacío ya dice que es
             opcional, y el botón de guardar no se apaga por él. */
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <Field label={t.dia} htmlFor="event-date">
                <input id="event-date" type="date" value={s.draft.date} onChange={e => s.handleDateChange(e.target.value)} className="field-input" />
              </Field>
            </div>
            <div className="flex-1">
              <Field label={t.anoDeNacimiento} htmlFor="event-birth-year">
                <input
                  id="event-birth-year"
                  type="number"
                  inputMode="numeric"
                  min={1900}
                  max={s.draft.date.slice(0, 4)}
                  value={s.draft.birth_year}
                  onChange={e => s.patch({ birth_year: e.target.value })}
                  placeholder="1949"
                  className="field-input"
                />
              </Field>
            </div>
          </div>
        ) : (
          <div className="flex gap-3 items-end">
            <div className="flex-1">
              <Field label={t.fecha} htmlFor="event-date">
                <input id="event-date" type="date" value={s.draft.date} onChange={e => s.handleDateChange(e.target.value)} className="field-input" />
              </Field>
            </div>
            <div className="flex flex-col items-center gap-1.5 pb-0.5">
              <span className="text-[11px] font-bold text-muted uppercase tracking-widest whitespace-nowrap">{tc.todoElDia}</span>
              {/* El interruptor se ve igual —44×24— pero lo que se toca es el
                  botón entero, 44×44: es el único control de la app que no puede
                  engordar sin dejar de parecer un interruptor, así que el pill
                  pasa a ser un `span` decorativo dentro. Es lo que ya hacía la
                  lista de franjas de Ajustes, donde se toca la fila entera. */}
              <button
                type="button"
                role="switch"
                aria-checked={s.draft.all_day}
                onClick={() => s.patch({ all_day: !s.draft.all_day })}
                className="flex h-11 w-11 items-center justify-center"
              >
                <span
                  aria-hidden="true"
                  className={`relative block h-6 w-11 rounded-full transition-colors duration-200 ${s.draft.all_day ? 'bg-primary-strong' : 'bg-line-strong'}`}
                >
                  <span className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-all duration-200 ${s.draft.all_day ? 'left-6' : 'left-1'}`} />
                </span>
              </button>
            </div>
          </div>
        )}

        {!s.draft.all_day && !s.esVacaciones && (
          <div className="space-y-2">
            {/* **El aviso es una campana al final de la fila de la hora** (24-12-2026), no una fila de píldoras
                debajo: avisar es «a qué hora», y ahí está. Solo en un plan con hora. Un cumpleaños o unas
                vacaciones ocupan días enteros, y «30 minutos antes de las 00:00» no es un aviso sino una alarma
                a medianoche; el resumen de las siete ya los cuenta. Llega a **toda la casa** que tenga los avisos
                activados, como el resumen del día. Sin aviso es lo normal y lo que viene puesto: nada cambia para
                quien no lo toca. Es un `select` nativo (en el móvil abre el selector del sistema, que no se recorta
                dentro del sheet) con la campana pintada encima, tintada cuando hay aviso. */}
            <div className={`grid items-end gap-3 ${conAviso ? 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]' : 'grid-cols-2'}`}>
              <Field label={t.inicio} htmlFor="event-start">
                <input id="event-start" type="time" value={s.draft.start_time} onChange={e => s.patch({ start_time: e.target.value })} className="field-input" aria-describedby={s.guardarSinHora ? idAyudaHora : undefined} />
              </Field>
              <Field label={t.fin} htmlFor="event-end">
                <input id="event-end" type="time" value={s.draft.end_time} onChange={e => s.patch({ end_time: e.target.value })} className="field-input" />
              </Field>
              {conAviso && (
                <div className="relative h-[46px] w-[46px] rounded-xl focus-within:ring-2 focus-within:ring-primary-strong">
                  <span
                    aria-hidden
                    className={`flex h-full w-full items-center justify-center rounded-xl border transition-colors ${
                      s.draft.remind_before_minutes !== null ? 'border-primary-strong bg-primary-strong text-white' : 'border-line bg-canvas text-muted'
                    }`}
                  >
                    <Bell size={18} strokeWidth={2.2} fill={s.draft.remind_before_minutes !== null ? 'currentColor' : 'none'} />
                  </span>
                  <select
                    aria-label={t.avisar}
                    value={s.draft.remind_before_minutes === null ? '' : String(s.draft.remind_before_minutes)}
                    onChange={e => s.patch({ remind_before_minutes: e.target.value === '' ? null : Number(e.target.value) })}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  >
                    <option value="">{t.sinAviso}</option>
                    {ANTELACIONES_DE_AVISO.map(a => (
                      <option key={a.minutos} value={a.minutos}>{t.antelaciones[a.minutos]}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            {s.guardarSinHora && <p id={idAyudaHora} className="text-xs text-muted">{t.sinHoraEsTodoElDia}</p>}
            {/* Lo que hace la campana, dicho siempre (27-12-2026): sin aviso no se decía nada, y una campana
                sin texto no explica que se puede tocar ni a quién le llega. */}
            {conAviso && (
              <p data-aviso-del-plan className="text-xs text-muted">
                {s.draft.remind_before_minutes !== null ? (
                  <><span className="font-bold text-ink">{t.antelaciones[s.draft.remind_before_minutes as keyof typeof t.antelaciones]}</span> · {t.leLlega}</>
                ) : (
                  <><span className="font-bold text-ink">{t.sinAviso}</span> · {t.sinAvisoExplica}</>
                )}
              </p>
            )}
          </div>
        )}

        {/* De quién es no aplica a un cumpleaños de fuera: no es de nadie de la
            casa, es de todos. Poner el color de alguien sería decir que le
            "toca" a esa persona, que es lo que significa el color en el resto
            de la app. */}
        {!s.esCumple && <AssigneePicker value={s.draft} onChange={s.patch} members={members} kids={kids} />}

        {/* El selector de repetición tampoco: un cumpleaños es anual por
            definición y el sheet lo apunta ya para veinte años. */}
        {mode === 'create' && !s.esDeRango && !s.esCumple && <EventRecurrenceFields s={s} />}

      </form>
    </BottomSheet>
  )
}
