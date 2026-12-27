'use client'

import { memo } from 'react'
import { format } from 'date-fns'
import { CasillaTarea } from '@/components/ui/CasillaTarea'
import { MarcaPrioridad } from '@/components/ui/MarcaPrioridad'
import { SectionLink } from '@/components/ui/SectionLink'
import { fondoDePersona, resolveAssignee } from '@/lib/assignees'
import { getLocalDateString, parseLocalDate } from '@/lib/date-utils'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import type { Child, FamilyMember, Task } from '@/types'

/**
 * Cuántas tareas de hoy caben en la tarjeta del día.
 *
 * La tarjeta no es la lista de tareas: comparte sitio con el saludo, los
 * cumpleaños, los planes y el menú, y es lo primero que se ve al abrir la app.
 * Sin tope, seis tareas atrasadas —que no es un caso raro, es lo que pasa en
 * cuanto una semana se tuerce— empujaban la compra y los planes fuera de la
 * primera pantalla, y lo urgente tapaba a lo de hoy. Es el mismo tope que ya
 * tenían "Lo demás por hacer" y "Próximos días", que es de donde viene la
 * medida.
 *
 * Cuatro y no cinco porque aquí el bloque es un invitado, no la sección.
 */
const MAX_VISIBLES = 4

interface TodayTasksProps {
  tasks: Task[]
  kids: Child[]
  members: FamilyMember[]
  onToggle: (id: string) => void
  /** Tocar el título la abre, como en Tareas y en el calendario. */
  onEdit: (task: Task) => void
}

/**
 * Las tareas que reclaman hoy, dentro de la tarjeta del día. Van con los planes
 * porque responden a la misma pregunta —"¿qué tengo hoy?"—: separarlas obligaba
 * a mirar dos bloques para saberlo, y la lista de abajo mezclaba lo de hoy con
 * lo de dentro de tres semanas.
 */
export const TodayTasks = memo(function TodayTasks({ tasks, kids, members, onToggle, onEdit }: TodayTasksProps) {
  const t = useT()
  const locale = localeDeFechas(useIdioma())
  if (tasks.length === 0) return null

  const textos = t.inicio.tareasDeHoy
  const hoy = getLocalDateString()
  // `selectTodayTasks` respeta el orden de `selectTasks`: primero lo atrasado,
  // después por fecha y por prioridad. Así que cortar por arriba deja fuera lo
  // menos urgente, no lo primero que llegó.
  const visibles = tasks.slice(0, MAX_VISIBLES)
  const restantes = tasks.length - visibles.length

  return (
    <div className="flex flex-col">
      <h2 className="border-b border-hairline px-4 py-2 text-xs font-bold text-muted">{textos.titulo}</h2>
      <ul className="divide-y divide-hairline">
        {visibles.map(task => {
          const vencida = !!task.due_date && task.due_date < hoy
          // De quién es (27-12-2026), con la misma etiqueta que Tareas y el calendario: «Tareas
          // de hoy» no decía a quién le tocaba cada una. Sin dueño no lleva nada: es de la casa.
          const asignado = resolveAssignee(task, members, kids)
          return (
            <li key={task.id} className="flex items-center gap-3 px-4 lg:py-3">
              <CasillaTarea
                hecha={false}
                onClick={() => onToggle(task.id)}
                ariaLabel={t.comun.tarea.marcar(task.title)}
                size="sm"
              />
              {/* `lg:flex-initial`: la tarjeta del día ocupa las dos columnas de
                  escritorio —es el titular de la pantalla— y con `flex-1` a
                  1440 px el nombre de la tarea se quedaba a la izquierda y su
                  "Atrasada · 17 jun" a novecientos píxeles, al otro extremo de
                  la fila. En móvil no cambia nada: ahí el texto llena el ancho
                  igual porque no cabe de otra forma. */}
              <button
                type="button"
                onClick={() => onEdit(task)}
                data-abrir-tarea
                className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 py-1 text-left lg:flex-initial"
              >
                <span className="min-w-0 text-sm font-semibold text-ink leading-snug wrap-anywhere">
                  {task.title}
                  <MarcaPrioridad prioridad={task.priority} className="ml-1" />
                </span>
                {asignado && (
                  <span
                    className="etiqueta-persona max-w-[7rem] px-1.5 py-0.5 text-[11px]"
                    style={{ backgroundColor: fondoDePersona(asignado.color) }}
                  >
                    {asignado.name}
                  </span>
                )}
              </button>
              {vencida && task.due_date && (
                <span className="flex-shrink-0 rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-bold text-danger-strong">
                  {textos.atrasada(format(parseLocalDate(task.due_date), textos.formatoAtrasada, { locale }))}
                </span>
              )}
            </li>
          )
        })}
        {restantes > 0 && (
          <li className="px-4 lg:py-2">
            <SectionLink href="/tasks">
              {textos.yMas(restantes)}
            </SectionLink>
          </li>
        )}
      </ul>
    </div>
  )
})
