import { parseISO, isBefore, isToday, startOfDay, format } from 'date-fns'
import type { Locale } from 'date-fns'
import { Repeat2 } from 'lucide-react'
import type { Child, FamilyMember, Task, TaskPriority } from '@/types'
import { fondoDePersona, resolveAssignee } from '@/lib/assignees'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { CasillaTarea } from '@/components/ui/CasillaTarea'
import { DeleteButton } from '@/components/ui/DeleteButton'
import { MarcaPrioridad } from '@/components/ui/MarcaPrioridad'

interface TaskItemProps {
  task: Task
  kids: Child[]
  members: FamilyMember[]
  onToggle: () => void
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
}

const PRIORITY_BORDER: Record<TaskPriority, string> = {
  high:   'border-l-danger',
  medium: 'border-l-sand',
  low:    'border-l-primary',
}

function formatDue(
  dateStr: string,
  textos: { hoy: string; formatoVencimiento: string },
  locale: Locale,
): { label: string; overdue: boolean; today: boolean } {
  const d = parseISO(dateStr)
  const today = startOfDay(new Date())
  if (isToday(d)) return { label: textos.hoy, overdue: false, today: true }
  return { label: format(d, textos.formatoVencimiento, { locale }), overdue: isBefore(d, today), today: false }
}

/**
 * Una tarea en la lista.
 *
 * **Borrar es un toque y se puede deshacer**: la papelera vive en el borde derecho
 * de la tarjeta, donde aterriza el pulgar al pasar la pantalla, y la red es el
 * «Deshacer» que el store ofrece después, no un paso de confirmación.
 *
 * **Se lee en un orden fijo** (27-12-2026): el título con la bandera de prioridad alta
 * (`MarcaPrioridad`, la misma de Inicio y del calendario), luego de quién es, cuándo
 * vence y si se repite, y las notas en su propia línea al final. Las notas iban en medio
 * de la fila, cortadas a 160 px, y empujaban la fecha a una segunda línea.
 */
export function TaskItem({ task, kids, members, onToggle, onEdit, onDelete }: TaskItemProps) {
  const t = useT()
  const idioma = useIdioma()
  const due = task.due_date ? formatDue(task.due_date, t.tareas.tarjeta, localeDeFechas(idioma)) : null
  const asignado = resolveAssignee(task, members, kids)
  // Quién la marcó. Solo una tarea que se completa del todo lo guarda: una que se
  // repite no se completa, le empuja la fecha, y ahí no queda a nombre de nadie.
  const hechaPor = task.completed && task.completed_by
    ? members.find(m => m.user_id === task.completed_by)?.display_name ?? null
    : null

  return (
    <div
      className={`bg-white rounded-2xl border border-line shadow-sm flex overflow-hidden border-l-4 ${PRIORITY_BORDER[task.priority]}`}
    >
      <CasillaTarea
        hecha={task.completed}
        onClick={onToggle}
        ariaLabel={task.completed ? t.comun.tarea.desmarcar(task.title) : t.comun.tarea.marcar(task.title)}
      />

      {/* Content — tap to edit */}
      <button
        onClick={() => onEdit(task)}
        className="flex-1 min-w-0 py-3 text-left"
      >
        <p
          className={`text-sm font-semibold leading-snug transition-colors wrap-anywhere ${
            task.completed ? 'line-through text-muted' : 'text-ink'
          }`}
        >
          {task.title}
          {!task.completed && <MarcaPrioridad prioridad={task.priority} conTexto className="ml-1.5" />}
        </p>

        {(due || asignado || hechaPor || task.recurrence !== 'none') && (
          <div className="flex items-center gap-x-2 gap-y-1 mt-1 flex-wrap">
            {/* De quién es, en su color y con nombre. Sin nombre no se sabría de
                quién es el color hasta habérselo aprendido, y "es de todos" no
                se dice con una etiqueta: se dice no poniendo ninguna.

                El color va de **fondo** y el nombre en tinta (`etiqueta-persona`,
                la misma del calendario), no el nombre pintado del color de la
                persona. Los seis colores de hijo de `PERSON_COLORS` están en
                L* 71-88 —pensados para llevar tinta encima— así que como color
                de texto sobre blanco daban hasta 1,5:1: "Cris" en rosa chicle
                era literalmente ilegible. */}
            {asignado && (
              <span
                className="etiqueta-persona max-w-[7rem] px-1.5 py-0.5 text-xs"
                style={{ backgroundColor: fondoDePersona(asignado.color) }}
              >
                {asignado.name}
              </span>
            )}
            {/* El rojo es solo para lo que va tarde; «Hoy» va en el salmón de hoy de toda la app
                (27-12-2026: llevaba el mismo fondo rojizo que lo atrasado y se leían igual). */}
            {due && (
              <span
                data-vence={due.overdue ? 'atrasada' : due.today ? 'hoy' : undefined}
                className={`text-xs font-bold tabular-nums px-1.5 py-0.5 rounded-full ${
                  due.overdue
                    ? 'bg-danger-soft text-danger-strong'
                    : due.today
                    ? 'bg-hoy text-hoy-strong'
                    : 'bg-surface text-muted'
                }`}
              >
                {due.label}
              </span>
            )}
            {task.recurrence !== 'none' && (
              <span className="flex items-center gap-0.5 text-xs font-bold text-muted">
                <Repeat2 size={12} strokeWidth={2.5} aria-hidden />
                {t.comun.recurrencias[task.recurrence]}
              </span>
            )}
            {hechaPor && (
              <span className="text-xs font-bold text-muted">{t.tareas.tarjeta.hechaPor(hechaPor)}</span>
            )}
          </div>
        )}
        {task.notes && (
          <p className="mt-1 truncate text-xs text-muted">{task.notes}</p>
        )}
      </button>

      {/* Borrar, en su propia columna. Al confirmar, la píldora crece y el
          título se encoge con su `min-w-0`. */}
      <div className="flex flex-shrink-0 items-center pr-1">
        <DeleteButton
          variant="inline"
          onClick={() => onDelete(task.id)}
          idleLabel={t.tareas.tarjeta.eliminar}
          ariaLabel={t.tareas.tarjeta.eliminarLaTarea(task.title)}
        />
      </div>
    </div>
  )
}
