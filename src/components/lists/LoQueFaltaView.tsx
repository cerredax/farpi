'use client'

import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { useT } from '@/lib/i18n/contexto'
import type { List, ListItem } from '@/types'
import { ListItemRow } from './ListItemRow'

interface LoQueFaltaViewProps {
  /** Lo pendiente de cada lista (`selectLoQueFalta`), ya filtrado por la búsqueda si la hay. */
  grupos: { list: List; items: ListItem[] }[]
  /** Lo que se está buscando, tal cual se escribió; vacío si no se busca. */
  busqueda: string
  onToggle: (id: string) => void
  onQuantity: (id: string, quantity: number) => void
  onEdit: (item: ListItem) => void
  onAbrirLista: (id: string) => void
  onApuntar: () => void
}

/**
 * **Todo lo que falta en casa, de una vez** (27-12-2026): lo pendiente de todas las listas, agrupado por lista con su
 * dibujo y su nombre, para consultarlo y marcarlo en el súper sin abrir cada lista por separado.
 *
 * **No es una pantalla nueva con su propio estado**: las filas son `ListItemRow`, las mismas de dentro de una lista
 * (marcar, las unidades con el 1 incluido, y tocar el nombre para editar y mover), y lo que pintan sale del mismo
 * `allListItems` del store. Marcar algo lo pasa a «Lo de siempre», así que desaparece de aquí y el aviso de abajo
 * ofrece «Deshacer»; el grupo que se queda sin nada desaparece con su última cosa.
 *
 * «Lo de siempre» no sale aquí: es el catálogo de cada lista, y sigue dentro de ella, a un toque de la cabecera del
 * grupo, que abre la lista.
 */
export function LoQueFaltaView({ grupos, busqueda, onToggle, onQuantity, onEdit, onAbrirLista, onApuntar }: LoQueFaltaViewProps) {
  const t = useT().listas.vista
  const buscando = busqueda.trim().length > 0
  const total = grupos.reduce((n, g) => n + g.items.length, 0)

  if (grupos.length === 0) {
    return buscando ? (
      <EmptyState emoji="🔍" title={t.sinCoincidencias} description={t.ningunoFalta(busqueda.trim())} />
    ) : (
      <EmptyState
        emoji="🧺"
        title={t.noFaltaNada}
        // `sm` y no el tamaño por defecto, que mide 40 px de alto: el mínimo de la casa son 44 (28-12-2026).
        action={<Button size="sm" onClick={onApuntar}>{t.apuntarAlgo}</Button>}
      />
    )
  }

  return (
    <div data-lo-que-falta className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-4 lg:items-start xl:grid-cols-3">
      {/* Buscando aquí se busca **solo en lo que falta**, y se dice: lo de siempre no aparece (para eso, «Por lista»). */}
      {buscando && (
        <p data-solo-lo-que-falta className="field-label px-1 lg:col-span-2 xl:col-span-3">{t.soloEnLoQueFalta(total)}</p>
      )}
      {grupos.map(({ list, items }) => (
        // Sin nombre de región a propósito: seis grupos serían seis landmarks. Los nombra su `h2`.
        <section key={list.id} data-grupo-lista={list.id} className="space-y-1">
          {/* La cabecera del grupo abre su lista: dentro está «Lo de siempre», el círculo de pedirlo otra vez y el catálogo. */}
          <h2>
            <button
              type="button"
              onClick={() => onAbrirLista(list.id)}
              aria-label={t.abrirLista(list.name, items.length)}
              className="flex min-h-11 w-full items-center gap-2 rounded-xl px-1 text-left transition-colors hover:bg-surface"
            >
              <span aria-hidden className="flex-shrink-0 text-lg leading-none">{list.emoji ?? '📋'}</span>
              <span data-nombre-lista className="min-w-0 flex-1 truncate text-xs font-bold uppercase tracking-widest text-muted">
                {list.name}
              </span>
              <span aria-hidden className="flex-shrink-0 rounded-full bg-line px-2 py-0.5 text-xs font-bold text-muted">{items.length}</span>
              <ChevronRight aria-hidden size={16} strokeWidth={2.4} className="flex-shrink-0 text-muted" />
            </button>
          </h2>
          <ul className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm divide-y divide-hairline">
            {items.map(item => (
              <li key={item.id}>
                <ListItemRow
                  item={item}
                  onToggle={() => onToggle(item.id)}
                  onQuantity={q => onQuantity(item.id, q)}
                  onEdit={() => onEdit(item)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
