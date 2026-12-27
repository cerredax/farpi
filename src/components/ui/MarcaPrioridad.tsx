'use client'

import { Flag } from 'lucide-react'
import { useT } from '@/lib/i18n/contexto'
import type { TaskPriority } from '@/types'

/**
 * **La marca de una tarea de prioridad alta**, la misma en Inicio, Tareas y el calendario (27-12-2026).
 *
 * Hasta entonces la prioridad solo se veía en Tareas, como la banda de 4 px al borde de la tarjeta: en Inicio y en
 * la agenda «Llamar al seguro del coche» se leía igual que «Poner una lavadora». Es una **bandera** y no un color:
 * la prioridad es un grado y el color dice «de quién» (ver `TASK_PRIORITIES`), así que lo que distingue es la forma,
 * que se lee igual en blanco y negro. El tono —el rojo legible, `danger-strong`, el mismo de la banda— solo acompaña.
 *
 * Solo la alta: marcar también la media y la baja sería pintar todas las filas para decir lo de siempre.
 * `conTexto` añade la palabra («Alta») donde hay sitio, en la tarjeta de Tareas; en el resto va la bandera sola, con
 * el nombre entero para quien escucha y en `title`.
 */
export function MarcaPrioridad({ prioridad, conTexto = false, className = '' }: { prioridad: TaskPriority; conTexto?: boolean; className?: string }) {
  const t = useT().comun
  if (prioridad !== 'high') return null
  return (
    <span
      data-prioridad="alta"
      title={t.prioridadAlta}
      className={`inline-flex flex-shrink-0 items-center gap-0.5 align-[-1px] text-[11px] font-bold text-danger-strong ${className}`}
    >
      <Flag size={12} strokeWidth={2.5} fill="currentColor" aria-hidden />
      {conTexto ? (
        <>
          <span aria-hidden>{t.prioridades.high}</span>
          <span className="sr-only">{t.prioridadAlta}</span>
        </>
      ) : (
        <span className="sr-only">{t.prioridadAlta}</span>
      )}
    </span>
  )
}
