'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useStore } from '@/lib/store-context'
import { selectTaskGroups, selectTaskMatches, selectTasksOf } from '@/lib/selectors'
import { assigneesConTareas } from '@/lib/assignees'
import { useT } from '@/lib/i18n/contexto'
import { ViewHeader } from '@/components/ui/ViewHeader'
import { TaskItem } from './TaskItem'
import { useTareaAMano } from './useTareaAMano'
import { EmptyState } from '@/components/ui/EmptyState'
import { Button } from '@/components/ui/Button'
import { SelectChip } from '@/components/ui/SelectChip'
import type { Task } from '@/types'

export function TasksView() {
  const tt = useT()
  const t = tt.tareas
  const { tasks, kids, members, currentMember, deleteTask } = useStore()
  // Marcar, abrir y apuntar: lo mismo que en Inicio y en el calendario (`useTareaAMano`).
  const tareaAMano = useTareaAMano()

  const [showCompleted, setShowCompleted]     = useState(false)
  const [busqueda, setBusqueda]               = useState('')
  // La clave de la persona por la que se filtra (`assigneeKeyOf`), o `null` para todas.
  const [persona, setPersona]                 = useState<string | null>(null)

  const buscando = busqueda.trim().length > 0
  // Solo se ofrece filtrar si hay a quién: con las tareas todas de la misma
  // persona (o todas de la casa) el filtro no separaría nada. Y si la persona
  // elegida se queda sin tareas —se reasignó la última—, se vuelve a «Todas» en
  // vez de dejar una lista vacía sin botón que la explique.
  const personas = assigneesConTareas(tasks, members, kids, t.compartidas)
  const hayQueFiltrar = personas.length > 1
  const personaActiva = hayQueFiltrar && personas.some(p => p.key === persona) ? persona : null
  const { pending, completed } = selectTaskGroups(selectTaskMatches(selectTasksOf(tasks, personaActiva), busqueda))

  // Buscando se enseña todo, lo mismo que hace el catálogo de una lista: si lo
  // único que coincide es una tarea ya hecha, dejarla debajo del pliegue sería
  // contestar "sin coincidencias" a una búsqueda que sí encontró algo. Y
  // mientras se busca no se ofrece plegar, que volvería a esconderla.
  const hechasVisibles = showCompleted || buscando

  const openCreate = () => tareaAMano.crear()
  const openEdit = tareaAMano.editar
  const handleToggle = (task: Task) => tareaAMano.marcar(task.id)

  const tituloCompletadas = (
    <>
      <h2 className="text-xs font-bold uppercase tracking-widest text-muted">{t.completadas}</h2>
      <span className="text-xs font-bold text-muted bg-line rounded-full px-2 py-0.5">{completed.length}</span>
    </>
  )

  return (
    <>
      {/* En escritorio se suelta la columna de móvil y las tareas van en dos
          columnas. La rejilla se pone en la propia `section` y la cabecera ocupa
          las dos, así no hace falta envolver la lista en un div nuevo: por
          debajo de `lg` el DOM es exactamente el de antes. */}
      <div className="max-w-lg mx-auto px-4 pt-5 pb-4 lg:max-w-5xl lg:px-6 lg:py-6">
        {/* La misma cabecera que Listas, Comidas y Documentos. El `+` estuvo
            flotando abajo a la derecha y era la única pantalla que lo ponía en
            otro sitio: se alcanzaba mejor con el pulgar, sí, pero a cambio
            había dos sitios distintos que aprenderse para lo mismo según en qué
            pantalla estuvieras. Con él se fue el `pb-28` que le hacía hueco
            para que no tapara la última tarea; el de la barra de abajo ya lo
            pone `AppShell`. */}
        <div className="mb-6 lg:mb-4">
          <ViewHeader
            buscador={{
              value: busqueda,
              onChange: setBusqueda,
              placeholder: t.placeholderBuscar,
              ariaLabel: t.buscar,
            }}
            onAdd={openCreate}
            addLabel={t.nuevaTarea}
          />
          {/* «¿Qué me toca a mí?» es lo primero que se pregunta en una casa con más
              de una persona. Los chips van en su propia fila con scroll lateral: en
              una familia de cinco no caben en 390 px, y partirlos en dos filas
              empujaría la lista media pantalla. Todos en el verde de siempre y no
              en el color de cada persona: el nombre sobre su color no llega al
              contraste con texto blanco (ver `fondoDePersona`). */}
          {hayQueFiltrar && (
            <div role="group" aria-label={t.filtrarPorPersona} className="mt-3 flex gap-2 overflow-x-auto pb-1">
              <div className="flex-shrink-0">
                <SelectChip selected={personaActiva === null} onClick={() => setPersona(null)}>{t.todas}</SelectChip>
              </div>
              {personas.map(p => (
                <div key={p.key} className="flex-shrink-0">
                  <SelectChip selected={personaActiva === p.key} onClick={() => setPersona(p.key)}>
                    {currentMember && p.member_id === currentMember.id ? t.mias : p.name}
                  </SelectChip>
                </div>
              ))}
            </div>
          )}
        </div>

        <section className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-3 lg:items-start">
          <div className="flex items-center justify-between px-1 mb-3 lg:col-span-2 lg:mb-0">
            <h2 className="text-xs font-bold uppercase tracking-widest text-muted">{t.pendientes}</h2>
            {pending.length > 0 && (
              <span className="text-xs font-bold text-muted bg-line rounded-full px-2 py-0.5">{pending.length}</span>
            )}
          </div>
          {pending.length === 0 ? (
            /* Tres estados y no dos: "no queda nada por hacer" y "aquí no ha
               habido nunca nada" no son lo mismo, y una familia que estrena la
               app se encontraba un "Todo al día" felicitándola por lo que no
               había hecho. La diferencia la lleva el título; la explicación de
               para qué sirve la pantalla se fue con las demás el 09-09-2026.
               Sin nada pendiente, el vacío ofrece **crear una** (28-12-2026), como «Lo que falta» en Listas:
               el `+` de arriba sigue, pero el vacío era lo único que se veía y no hacía nada. */
            <div className="bg-white rounded-2xl border border-line shadow-sm lg:col-span-2">
              {buscando ? (
                <EmptyState emoji="🔍" title={t.sinCoincidencias} description={t.ningunaPendienteCon(busqueda.trim())} />
              ) : tasks.length === 0 ? (
                <EmptyState emoji="🗒️" title={t.sinTareas} action={<Button size="sm" onClick={openCreate}>{t.crearTarea}</Button>} />
              ) : (
                <EmptyState emoji="✅" title={t.todoAlDia} action={<Button size="sm" onClick={openCreate}>{t.crearTarea}</Button>} />
              )}
            </div>
          ) : (
            pending.map(task => <TaskItem key={task.id} task={task} kids={kids} members={members} onToggle={() => handleToggle(task)} onEdit={openEdit} onDelete={deleteTask} />)
          )}
        </section>

        {completed.length > 0 && (
          <section className="mt-6 space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-3 lg:items-start">
            {buscando ? (
              <div className="flex items-center gap-2 px-1 py-1.5 mb-2 lg:col-span-2 lg:mb-0">
                {tituloCompletadas}
              </div>
            ) : (
              <button onClick={() => setShowCompleted(v => !v)} aria-expanded={showCompleted} className="flex min-h-11 items-center gap-2 px-1 mb-2 w-full text-left rounded-xl hover:bg-surface transition-colors lg:col-span-2 lg:mb-0">
                {tituloCompletadas}
                <span className="ml-auto text-muted">{showCompleted ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</span>
              </button>
            )}
            {hechasVisibles && completed.map(task => <TaskItem key={task.id} task={task} kids={kids} members={members} onToggle={() => handleToggle(task)} onEdit={openEdit} onDelete={deleteTask} />)}
          </section>
        )}
      </div>

      {tareaAMano.sheets}
    </>
  )
}
