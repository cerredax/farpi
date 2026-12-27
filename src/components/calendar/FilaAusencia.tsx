'use client'

import { Armchair, Palmtree } from 'lucide-react'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { eventColor, fondoDePersona, resolveAssignee } from '@/lib/assignees'
import { isVacation } from '@/lib/events'
import { periodoDeAusencia } from '@/lib/ausencias'
import type { Child, Event, FamilyMember } from '@/types'

/**
 * Una ausencia en una lista: **quién**, en su etiqueta de color, y **qué y hasta cuándo**, entero
 * («Carlos · Vacaciones del 15 al 21 de junio»). La fila entera es un botón que la abre para editarla
 * (27-12-2026). La usan el detalle del día y la agenda.
 *
 * Hasta entonces el detalle del día decía «Carlos · vacaciones» en una pastilla que no se podía tocar, así
 * que para saber hasta cuándo, o para cambiarlo, había que ir a buscar el bloque «Vacaciones y descansos».
 *
 * El icono repite el tipo para quien no lee la línea entera: la palmera son vacaciones, el sillón un
 * descanso, los mismos del bloque «Vacaciones y descansos».
 */
export function FilaAusencia({ event, kids, members, onEdit, mostrarPersona = true }: {
  event: Event
  kids: Child[]
  members: FamilyMember[]
  onEdit: (event: Event) => void
  /** Sin la etiqueta del nombre: en la agenda por persona ya lo dice el rótulo del grupo. */
  mostrarPersona?: boolean
}) {
  const t = useT()
  const locale = localeDeFechas(useIdioma())
  const quien = resolveAssignee(event, members, kids)?.name ?? t.comun.familia
  const periodo = periodoDeAusencia(event, t.calendario, locale)
  const Icono = isVacation(event) ? Palmtree : Armchair

  return (
    <button
      type="button"
      onClick={() => onEdit(event)}
      aria-label={t.calendario.ausencia.editar(quien, periodo)}
      data-fila-ausencia={event.kind}
      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1.5 py-2 text-left transition-colors hover:bg-canvas"
    >
      <Icono size={15} strokeWidth={2.2} aria-hidden className="w-10 flex-shrink-0 text-muted" />
      {mostrarPersona && (
        <span
          className="etiqueta-persona max-w-[6rem] flex-shrink-0 px-1.5 py-0.5 text-[11px]"
          style={{ backgroundColor: fondoDePersona(eventColor(event, members, kids)) }}
        >
          {quien}
        </span>
      )}
      <span className="min-w-0 flex-1 text-sm font-semibold leading-snug text-ink">{periodo}</span>
    </button>
  )
}
