import { CardSection } from './Card'

interface HomeSectionProps {
  label: string
  /** Con `emptyState`, para las secciones que se quedan diciendo qué pasa. Una
   *  sección que preferiría desaparecer no los pasa: devuelve `null` y ya. */
  isEmpty?: boolean
  emptyState?: React.ReactNode
  /** Lo que se puede hacer aquí mismo, en el rótulo de la sección. */
  accion?: React.ReactNode
  /** El enlace del pie. Sin él no se pinta la franja (la cesta no lleva, desde el 28-12-2026). */
  footer?: React.ReactNode
  children: React.ReactNode
}

export function HomeSection({ label, isEmpty = false, emptyState = null, accion, footer, children }: HomeSectionProps) {
  return (
    <CardSection label={label} accion={accion}>
      {/* Una sola tarjeta para todas las secciones de Inicio (24-12-2026): blanca, con borde fino y sin
          filo de color a un lado. Los cuatro colores de acento y los iconos en burbuja no significaban nada
          —no decían de quién era ni qué urgía— y cada sección se leía con un lenguaje distinto. */}
      <div className="bg-white rounded-2xl border border-line shadow-sm overflow-hidden">
        {isEmpty ? emptyState : children}
        {footer && (
          <div className="border-t border-hairline px-4">
            {footer}
          </div>
        )}
      </div>
    </CardSection>
  )
}
