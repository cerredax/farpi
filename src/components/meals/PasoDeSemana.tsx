import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useT } from '@/lib/i18n/contexto'

interface PasoDeSemanaProps {
  /** Si se está mirando la semana de hoy: entonces no hay botón de volver. */
  enLaDeHoy: boolean
  /** Qué dice el botón de volver: «Volver a hoy» en el móvil y «Hoy» en escritorio, como el calendario. */
  textoHoy: string
  onHoy: () => void
  onAnterior: () => void
  onSiguiente: () => void
}

/**
 * Pasar de semana en Comidas, de siete en siete días desde hoy, en el móvil y en escritorio.
 *
 * Eran dos copias en `MealsView` (27-12-2026), y la de escritorio llevaba las flechas a 32 px dentro de una pastilla
 * gris, por debajo de los 44 que pide la casa: la suite no lo veía porque solo mide los controles a 390 px. Ahora son
 * las del móvil en los dos sitios, 44 px y sin pastilla, como las del calendario.
 *
 * El botón de volver **solo sale estando en otra semana**: en la de hoy no hay adónde volver y sería un botón que no
 * hace nada. Va **a la izquierda** de las flechas para que estas no se muevan cuando aparece.
 */
export function PasoDeSemana({ enLaDeHoy, textoHoy, onHoy, onAnterior, onSiguiente }: PasoDeSemanaProps) {
  const t = useT().comidas.vista
  const FLECHA = 'flex h-11 w-11 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface hover:text-ink'

  return (
    <div className="flex flex-shrink-0 items-center gap-1">
      {!enLaDeHoy && (
        <button
          type="button"
          onClick={onHoy}
          className="min-h-11 rounded-xl px-3 text-xs font-bold text-primary-strong hover:bg-primary-tint"
        >
          {textoHoy}
        </button>
      )}
      <button type="button" onClick={onAnterior} aria-label={t.semanaAnterior} className={FLECHA}>
        <ChevronLeft size={18} strokeWidth={2} />
      </button>
      <button type="button" onClick={onSiguiente} aria-label={t.semanaSiguiente} className={FLECHA}>
        <ChevronRight size={18} strokeWidth={2} />
      </button>
    </div>
  )
}
