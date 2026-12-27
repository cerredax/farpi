'use client'

import { memo, useMemo } from 'react'
import { format } from 'date-fns'
import { HomeSection } from '@/components/ui/HomeSection'
import { SectionLink } from '@/components/ui/SectionLink'
import { CasillaTarea } from '@/components/ui/CasillaTarea'
import { MarcaPrioridad } from '@/components/ui/MarcaPrioridad'
import { parseLocalDate } from '@/lib/date-utils'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import type { Task } from '@/types'

interface HomeTasksProps {
  /** Solo lo que no es de hoy: lo de hoy vive en la tarjeta del día. */
  pendingTasks: Task[]
  /**
   * Las del día elegido en «Esta semana», que ya se ven en su detalle y aquí no se repiten (27-12-2026): se dice
   * cuántas son y dónde están, en una línea. `null` si no hay ninguna.
   */
  enLaSemana?: { dia: Date; cuantas: number } | null
  onToggle: (id: string) => void
  /** Tocar el título la abre, como en Tareas y en el calendario. */
  onEdit: (task: Task) => void
}

export const HomeTasks = memo(function HomeTasks({ pendingTasks, enLaSemana = null, onToggle, onEdit }: HomeTasksProps) {
  const t = useT()
  const locale = localeDeFechas(useIdioma())
  const visible = useMemo(() => pendingTasks.slice(0, 5), [pendingTasks])

  // Sin nada pendiente, la sección entera desaparece en vez de enseñar "La casa
  // está al día". Inicio contesta "¿qué hay que saber hoy?", y una tarjeta que
  // ocupa lo mismo que tres tareas para decir que no hay ninguna es ruido en la
  // única pantalla donde el sitio se paga caro. Los demás vacíos de Inicio sí se
  // quedan: el del menú y el de la compra dicen algo que se hace ("improvisar
  // también cuenta"), no solo que no hay nada.
  if (visible.length === 0 && !enLaSemana) return null

  return (
    <HomeSection
      label={t.inicio.tareas.titulo}
      footer={
        <SectionLink href="/tasks">{t.inicio.tareas.verTodas}</SectionLink>
      }
    >
      <ul className="divide-y divide-hairline">
        {visible.map(task => (
          // Igual que la compra: en el móvil la fila mide lo que el botón de marcar (44 px); el
          // relleno de 12 px de arriba y abajo la dejaba en 68 y cinco tareas ocupaban media pantalla.
          <li key={task.id} className="flex items-center gap-3 px-4 py-0 lg:py-3">
            <CasillaTarea
              hecha={false}
              onClick={() => onToggle(task.id)}
              ariaLabel={t.comun.tarea.marcar(task.title)}
              size="sm"
            />
            <button
              type="button"
              onClick={() => onEdit(task)}
              data-abrir-tarea
              className="flex min-h-11 min-w-0 flex-1 items-center text-left"
            >
              <span className="text-sm font-medium text-ink leading-snug wrap-anywhere">
                {task.title}
                <MarcaPrioridad prioridad={task.priority} className="ml-1" />
              </span>
            </button>
            {task.due_date && (
              <span className="text-xs font-semibold text-muted flex-shrink-0 tabular-nums">
                {/* «18 jun», como en Tareas: aquí salía «06/18», mes y día al revés, en una app en español. */}
                {format(parseLocalDate(task.due_date), t.tareas.tarjeta.formatoVencimiento, { locale })}
              </span>
            )}
          </li>
        ))}
      </ul>
      {/* Lo que el detalle de la semana ya enseña, contado y no repetido. */}
      {enLaSemana && (
        <p data-en-la-semana className={`px-4 py-2.5 text-xs font-semibold text-muted ${visible.length > 0 ? 'border-t border-hairline' : ''}`}>
          {t.inicio.tareas.enLaSemana(enLaSemana.cuantas, format(enLaSemana.dia, t.inicio.tareas.formatoDia, { locale }))}
        </p>
      )}
    </HomeSection>
  )
})
