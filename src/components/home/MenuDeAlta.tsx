'use client'

import { CalendarPlus, ListChecks, ShoppingBasket } from 'lucide-react'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { useT } from '@/lib/i18n/contexto'

/** Lo que se puede apuntar desde el `+` de Inicio: cada cosa abre su formulario de siempre. */
export type QueApuntar = 'plan' | 'tarea' | 'compra'

interface MenuDeAltaProps {
  open: boolean
  /**
   * El nombre de la cesta a la que iría lo de la compra, o `null` si la casa no
   * tiene ninguna lista: entonces la fila no se ofrece, igual que el `+` de la
   * cesta no se pinta sin ella.
   */
  cesta: string | null
  onElegir: (que: QueApuntar) => void
  onClose: () => void
}

/**
 * ¿Qué se quiere apuntar? Un plan, una tarea o algo de la compra.
 *
 * Es un sheet y no un menú flotante porque **no se crean overlays propios** y porque
 * en el móvil es lo que se alcanza con el pulgar. Cada fila cierra este sheet y abre
 * el formulario que ya existe —el del calendario, el de Tareas, el de la cesta—:
 * apuntar desde Inicio no tiene formularios propios, solo un atajo.
 *
 * **Sin entrada de historial** (`historial={false}`), como `MoreMenu`: cierra y abre
 * otro sheet en el mismo instante, y la entrada que añade este chocaría con la que
 * añade el siguiente.
 */
export function MenuDeAlta({ open, cesta, onElegir, onClose }: MenuDeAltaProps) {
  const t = useT().inicio.alta
  const filas = [
    { que: 'plan' as const, label: t.plan, icon: CalendarPlus },
    { que: 'tarea' as const, label: t.tarea, icon: ListChecks },
    ...(cesta ? [{ que: 'compra' as const, label: t.enCesta(cesta), icon: ShoppingBasket }] : []),
  ]

  return (
    <BottomSheet open={open} title={t.titulo} onClose={onClose} historial={false}>
      <div className="px-5 pb-8 pt-1">
        <div className="divide-y divide-hairline overflow-hidden rounded-2xl border border-surface bg-white shadow-sm">
          {filas.map(({ que, label, icon: Icon }) => (
            <button
              key={que}
              type="button"
              onClick={() => onElegir(que)}
              className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-sm font-semibold text-ink transition-colors hover:bg-canvas"
            >
              <Icon size={18} strokeWidth={2} className="flex-shrink-0 text-primary-strong" aria-hidden />
              <span className="min-w-0 truncate">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </BottomSheet>
  )
}
