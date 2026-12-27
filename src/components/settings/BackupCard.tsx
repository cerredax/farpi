'use client'

import { Download } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { useStore } from '@/lib/store-context'
import { resumenDeExportacion } from '@/lib/export'
import { useT } from '@/lib/i18n/contexto'

/**
 * Descargar una copia de todo.
 *
 * Va en "Tu familia" y no en "Cuenta y seguridad" por dos razones: son datos de la
 * familia y no de tu cuenta, y ese otro bloque está oculto en modo demo, lo que
 * dejaría esta función sin poder probarse en la suite.
 *
 * La tarjeta solo cuenta qué hay y abre `BackupSheet`, que es donde se elige qué
 * lleva y cómo se guarda. El sheet va fuera de esta tarjeta, como hermano de la
 * pantalla en `SettingsView`: aquí dentro quedaría en un contenedor con
 * `space-y-*`, y eso le sube el ancla (ver CLAUDE.md).
 *
 * No hay pantalla de restauración, y es deliberado: una restauración de un clic es
 * bastante maquinaria para algo que pasará cero o una vez, y con el archivo delante
 * se resuelve con un script. El camino de vuelta está escrito en
 * `docs/project-status.md`, que es donde sirve de algo si un día no hay app.
 */
export function BackupCard({ onPreparar }: { onPreparar: () => void }) {
  const c = useT().ajustes.copia
  const {
    family, members, invites, kids, allEvents, tasks, lists, allListItems,
    meals, notes, fixedEntries, budgets, expenses, quotes, documents,
  } = useStore()

  const datos = {
    family, members, invites, kids,
    events: allEvents, tasks, lists,
    listItems: allListItems, meals, notes,
    fixedEntries, budgets, expenses, quotes, documents,
  }

  return (
    <Card className="space-y-3">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-2xl bg-canvas text-primary">
          <Download size={18} strokeWidth={2.3} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-black text-ink">{c.titulo}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {c.explicacion}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onPreparar}
        className="min-h-11 w-full rounded-xl border border-line py-2.5 text-sm font-semibold text-primary-strong transition-colors hover:bg-primary-tint"
      >
        {c.preparar}
      </button>

      {/* El recuento, a secas y como un albarán. Es lo que hace que una copia dé
          confianza: "descargar una copia" no dice si va vacía. */}
      <p className="text-xs text-muted">{resumenDeExportacion(datos, c.resumen)}</p>
      <p className="text-xs leading-relaxed text-muted">{c.cifradaPorDefecto}</p>
    </Card>
  )
}
