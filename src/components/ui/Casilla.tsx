'use client'

import { Check } from 'lucide-react'

/**
 * Una casilla de formulario con su texto: **la casilla nativa, invisible, ocupa la fila entera** y lo que se ve es
 * un cuadrado de 24 px, como el de `CasillaTarea`. Así el control mide lo que la fila —44 px de alto como mínimo,
 * la regla de la casa— sin dibujar un cuadrado de 44, y sigue siendo un `<input type="checkbox">` de verdad: el
 * teclado, el lector de pantalla y el `required` del formulario funcionan solos (28-12-2026).
 */
export function Casilla({
  checked,
  onChange,
  children,
  className = '',
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  children: React.ReactNode
  className?: string
}) {
  return (
    <label className={`relative flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-ink ${className}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={e => onChange(e.target.checked)}
        className="peer absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-strong"
      />
      <span
        aria-hidden
        className="pointer-events-none flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md border-2 border-muted bg-white transition-colors peer-checked:border-primary-strong peer-checked:bg-primary-strong"
      >
        <Check size={15} strokeWidth={3.5} className="text-white" />
      </span>
      <span className="pointer-events-none">{children}</span>
    </label>
  )
}
