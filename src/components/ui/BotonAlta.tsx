import { Plus } from 'lucide-react'
import type { ButtonHTMLAttributes } from 'react'

interface BotonAltaProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> {
  /** Qué apunta: «Nueva lista», «Añadir comida»… Es su único nombre, porque lo que se ve es solo el `+`. */
  label: string
}

/**
 * El `+` redondo de alta: verde de marca, 44 px, arriba a la derecha de la pantalla.
 *
 * Vive aquí desde el 27-12-2026 porque estaba copiado a mano, clase por clase, en cuatro sitios (`ViewHeader`, la
 * tarjeta de hoy de Inicio, el escritorio de Comidas y la cabecera del calendario), y el del calendario ya se había
 * separado de los otros tres: el trazo más grueso y un encogerse al pulsar que los demás no hacían. Es lo mismo que les
 * pasó a los botones primarios escritos a mano, que se quedaron atrás cuando cambió la paleta.
 *
 * `className` es para colocarlo (márgenes, `ml-auto`), no para cambiarle la cara.
 */
export function BotonAlta({ label, className = '', type = 'button', ...props }: BotonAltaProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-primary-strong text-white shadow-md transition-colors hover:bg-primary-deep ${className}`}
      {...props}
    >
      <Plus size={20} />
    </button>
  )
}
