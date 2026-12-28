'use client'

import { Armchair, Palmtree } from 'lucide-react'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { eventColor, fondoDePersona, resolveAssignee, type Assignee } from '@/lib/assignees'
import { isVacation } from '@/lib/events'
import { fechasDeAusencia, periodoDeAusencia } from '@/lib/ausencias'
import type { Child, Event, FamilyMember } from '@/types'

/**
 * Una ausencia en una lista: **quién**, en su etiqueta de color, y **qué y hasta cuándo**, entero
 * («Carlos · Vacaciones del 15 al 21 de junio»). La fila entera es un botón que la abre para editarla
 * (27-12-2026). La usan el detalle del día y los resultados del buscador; el bloque de la agenda va por
 * persona, con `AusenciasDePersona`.
 *
 * Hasta entonces el detalle del día decía «Carlos · vacaciones» en una pastilla que no se podía tocar, así
 * que para saber hasta cuándo, o para cambiarlo, había que ir a buscar el bloque «Vacaciones y descansos».
 *
 * El icono repite el tipo para quien no lee la línea entera: la palmera son vacaciones, el sillón un
 * descanso, los mismos del bloque «Vacaciones y descansos».
 */
export function FilaAusencia({ event, kids, members, onEdit }: {
  event: Event
  kids: Child[]
  members: FamilyMember[]
  onEdit: (event: Event) => void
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
      <span
        className="etiqueta-persona max-w-[6rem] flex-shrink-0 px-1.5 py-0.5 text-[11px]"
        style={{ backgroundColor: fondoDePersona(eventColor(event, members, kids)) }}
      >
        {quien}
      </span>
      <span className="min-w-0 flex-1 text-sm font-semibold leading-snug text-ink">{periodo}</span>
    </button>
  )
}

/**
 * Las ausencias de **una persona** en la agenda: su nombre **una vez** y cada periodo en su pastilla, que
 * envuelven (28-12-2026). Hasta entonces el bloque iba una fila por periodo, cada una con su nombre, y una
 * abuela con ocho descansos en el tramo eran ocho filas de 44 px con «Abuela» en todas. Es la forma del bloque
 * «Vacaciones y descansos» de debajo del mes, y por la misma razón: la pregunta es «¿con quién puedo contar?»,
 * y en casa se piensa por personas.
 *
 * Cada pastilla sigue siendo **su** ausencia y la abre para editarla; agrupar mueve el nombre, no fusiona
 * eventos. **La pastilla dice solo las fechas, cortas** («17–18 jun», `fechasDeAusencia`), y el tipo lo dice
 * su icono: con la frase entera («Descansa del 17 al 18 de junio») cabía una por renglón en un móvil y no se
 * ahorraba nada. Lo que en el bloque de debajo del mes hizo falta escribir —el verbo, porque «el 22 sep»
 * suelto no decía si ese día faltaba o estaba— aquí lo dicen la pastilla con su icono, que la separa de la
 * siguiente, y el título del bloque. La frase entera es su nombre accesible y su `title`.
 * `data-fila-ausencia` se queda con el nombre de siempre: marca una ausencia de la lista, sea fila o pastilla.
 *
 * `conNombre={false}` en la agenda por persona, donde el nombre ya es el rótulo del grupo.
 */
export function AusenciasDePersona({ persona, ausencias, onEdit, conNombre = true }: {
  persona: Assignee
  ausencias: Event[]
  onEdit: (event: Event) => void
  conNombre?: boolean
}) {
  const t = useT()
  const locale = localeDeFechas(useIdioma())

  return (
    <div className="flex items-start gap-2">
      {/* «Familia» sobre el gris neutro, como su rótulo en la agenda por persona: su amarillo se confunde con
          el color de un plan. `mt-3` centra el nombre con la primera pastilla (44 px de alto). */}
      {conNombre && (
        <span
          className={`etiqueta-persona mt-3 max-w-[6rem] flex-shrink-0 px-1.5 py-0.5 text-[11px] ${persona.key === 'familia' ? 'bg-surface' : ''}`}
          style={persona.key === 'familia' ? undefined : { backgroundColor: fondoDePersona(persona.color) }}
        >
          {persona.name}
        </span>
      )}
      {/* `gap-1` y no `gap-x-1`: al partirse la línea, sin el hueco vertical las pastillas se pegan. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
        {ausencias.map(event => {
          const periodo = periodoDeAusencia(event, t.calendario, locale)
          const Icono = isVacation(event) ? Palmtree : Armchair
          return (
            <button
              key={event.id}
              type="button"
              onClick={() => onEdit(event)}
              aria-label={t.calendario.ausencia.editar(persona.name, periodo)}
              title={periodo}
              data-fila-ausencia={event.kind}
              className="flex min-h-11 items-center gap-1 rounded-xl bg-surface px-2 text-left text-xs font-semibold text-ink transition-colors hover:bg-line"
            >
              <Icono size={13} strokeWidth={2.2} aria-hidden className="flex-shrink-0 text-muted" />
              {fechasDeAusencia(event, t.calendario, locale)}
            </button>
          )
        })}
      </div>
    </div>
  )
}
