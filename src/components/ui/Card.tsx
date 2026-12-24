import { HTMLAttributes } from 'react'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padded?: boolean
}

export function Card({ className = '', padded = true, children, ...props }: CardProps) {
  return (
    <div
      className={`bg-white rounded-2xl shadow-sm border border-surface ${padded ? 'p-4' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  )
}

interface CardSectionProps {
  label: string
  /** Lo que se puede hacer en la sección desde su propio rótulo, a la derecha. */
  accion?: React.ReactNode
  children: React.ReactNode
}

export function CardSection({ label, accion, children }: CardSectionProps) {
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 px-1 text-xs font-bold uppercase tracking-widest text-muted">
        {label}
        {accion && <span className="ml-auto">{accion}</span>}
      </h2>
      {children}
    </section>
  )
}
