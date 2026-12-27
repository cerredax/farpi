'use client'

import { Check } from 'lucide-react'

interface CasillaTareaProps {
  hecha: boolean
  onClick: () => void
  /** Con el nombre de la tarea dentro: «Marcar "Pagar el comedor" como hecha». */
  ariaLabel: string
  /** sm para las filas apretadas del calendario y de Inicio; md, el de Tareas. */
  size?: 'sm' | 'md'
  className?: string
}

/**
 * La casilla de una tarea: **cuadrada, vacía si falta y verde con su tic si está hecha**.
 *
 * Hasta el 27-12-2026 las tareas usaban `CircleCheck`, el círculo de las listas, que
 * pinta un tic gris también cuando la tarea está pendiente: un círculo con tic se lee
 * como «hecho», y en Inicio, Tareas y el calendario había que adivinar si la tarea
 * estaba hecha o no. La casilla es la convención de siempre para «por hacer»: vacía,
 * falta; marcada, está. El círculo se queda en las listas, donde significa otra cosa
 * («ya lo tenemos») y no tiene que parecerse a esto.
 *
 * El área de toque es el botón de fuera (48 × 44), no el cuadrado.
 */
export function CasillaTarea({ hecha, onClick, ariaLabel, size = 'md', className = '' }: CasillaTareaProps) {
  const lado = size === 'sm' ? 'h-5 w-5' : 'h-6 w-6'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-pressed={hecha}
      data-casilla-tarea={hecha ? 'hecha' : 'pendiente'}
      className={`group flex min-h-11 w-12 flex-shrink-0 items-center justify-center transition-colors active:bg-primary-tint ${className}`}
    >
      <span
        className={`flex items-center justify-center rounded-md border-2 transition-colors duration-200 ${lado} ${
          hecha
            ? 'border-primary-strong bg-primary-strong'
            : 'border-muted bg-white group-hover:border-primary-strong'
        }`}
      >
        {hecha && <Check size={size === 'sm' ? 12 : 15} strokeWidth={3.5} className="text-white" aria-hidden />}
      </span>
    </button>
  )
}
