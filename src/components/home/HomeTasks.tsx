'use client'

import { memo, useMemo } from 'react'
import { format } from 'date-fns'
import { HomeSection } from '@/components/ui/HomeSection'
import { SectionLink } from '@/components/ui/SectionLink'
import { CircleCheck } from '@/components/ui/CircleCheck'
import { parseLocalDate } from '@/lib/date-utils'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import type { Task } from '@/types'

interface HomeTasksProps {
  /** Solo lo que no es de hoy: lo de hoy vive en la tarjeta del día. */
  pendingTasks: Task[]
  onToggle: (id: string) => void
}

export const HomeTasks = memo(function HomeTasks({ pendingTasks, onToggle }: HomeTasksProps) {
  const t = useT()
  const locale = localeDeFechas(useIdioma())
  const visible = useMemo(() => pendingTasks.slice(0, 5), [pendingTasks])

  // Sin nada pendiente, la sección entera desaparece en vez de enseñar "La casa
  // está al día". Inicio contesta "¿qué hay que saber hoy?", y una tarjeta que
  // ocupa lo mismo que tres tareas para decir que no hay ninguna es ruido en la
  // única pantalla donde el sitio se paga caro. Los demás vacíos de Inicio sí se
  // quedan: el del menú y el de la compra dicen algo que se hace ("improvisar
  // también cuenta"), no solo que no hay nada.
  if (visible.length === 0) return null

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
            <CircleCheck
              checked={false}
              onClick={() => onToggle(task.id)}
              ariaLabel={t.inicio.tareas.marcarCompletada}
              size="sm"
              className="w-10"
            />
            <p className="flex-1 text-sm font-medium text-ink leading-snug">{task.title}</p>
            {task.due_date && (
              <span className="text-[11px] font-semibold text-muted flex-shrink-0">
                {/* «18 jun», como en Tareas: aquí salía «06/18», mes y día al revés, en una app en español. */}
                {format(parseLocalDate(task.due_date), t.tareas.tarjeta.formatoVencimiento, { locale })}
              </span>
            )}
          </li>
        ))}
      </ul>
    </HomeSection>
  )
})
