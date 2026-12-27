'use client'

import { useState } from 'react'
import { useStore } from '@/lib/store-context'
import { getLocalDateString } from '@/lib/date-utils'
import { pideConfirmarAlMarcar } from '@/lib/marcar-tarea'
import { OffDayConfirmDialog } from './OffDayConfirmDialog'
import { TaskSheet } from './TaskSheet'
import type { Task } from '@/types'

type Formulario =
  | { modo: 'edit'; tarea: Task }
  | { modo: 'create'; propuesta?: { due_date?: string; title?: string } }

/**
 * Lo que se hace con una tarea desde cualquier pantalla: marcarla, abrirla y apuntar
 * una nueva.
 *
 * Existe desde el 27-12-2026 porque cada pantalla lo resolvía a su manera: Inicio y
 * Tareas preguntaban antes de marcar una tarea de otro día y el calendario no; en
 * Tareas tocar el título abría la tarea, y en Inicio y el calendario no hacía nada.
 * Ahora las tres usan esto, y la regla de cuándo se pregunta vive en
 * `lib/marcar-tarea.ts`.
 *
 * `sheets` va en el JSX de la pantalla, **fuera** de cualquier `space-y-*` (ver
 * CLAUDE.md): son un `TaskSheet` y el diálogo de confirmación.
 */
export function useTareaAMano() {
  const { tasks, kids, members, createTask, updateTask, deleteTask, toggleTask } = useStore()
  const [porConfirmar, setPorConfirmar] = useState<Task | null>(null)
  const [formulario, setFormulario] = useState<Formulario>({ modo: 'create' })
  const [abierto, setAbierto] = useState(false)

  function marcar(id: string) {
    const tarea = tasks.find(t => t.id === id)
    if (!tarea) return
    if (pideConfirmarAlMarcar(tarea, getLocalDateString())) setPorConfirmar(tarea)
    else void toggleTask(id)
  }

  function editar(tarea: Task) {
    setFormulario({ modo: 'edit', tarea })
    setAbierto(true)
  }

  function crear(propuesta?: { due_date?: string; title?: string }) {
    setFormulario({ modo: 'create', propuesta })
    setAbierto(true)
  }

  const sheets = (
    <>
      <TaskSheet
        key={formulario.modo === 'edit' ? `edit-${formulario.tarea.id}` : 'create'}
        open={abierto}
        mode={formulario.modo}
        initial={formulario.modo === 'edit' ? formulario.tarea : null}
        propuesta={formulario.modo === 'create' ? formulario.propuesta : undefined}
        kids={kids}
        members={members}
        onClose={() => setAbierto(false)}
        onCreate={createTask}
        onUpdate={updateTask}
        onDelete={deleteTask}
      />
      <OffDayConfirmDialog
        open={!!porConfirmar}
        task={porConfirmar}
        onConfirm={() => { if (porConfirmar) void toggleTask(porConfirmar.id); setPorConfirmar(null) }}
        onCancel={() => setPorConfirmar(null)}
      />
    </>
  )

  return { marcar, editar, crear, sheets }
}
