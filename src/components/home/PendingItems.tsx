'use client'

import Link from 'next/link'
import { ChevronRight, Mic, Plus } from 'lucide-react'
import { memo, useMemo } from 'react'
import { HomeSection } from '@/components/ui/HomeSection'
import { CircleCheck } from '@/components/ui/CircleCheck'
import { EmptyState } from '@/components/ui/EmptyState'
import { ROUTES } from '@/lib/constants'
import { PARAMETRO_VISTA_DE_LISTAS, selectPendingItemsByList } from '@/lib/selectors'
import { useT } from '@/lib/i18n/contexto'
import type { PendingItem } from '@/types'

/**
 * Cuántas cosas de la cesta principal se ven sin tocar nada.
 *
 * Tres: es lo que cabe sin empujar «Lo que viene» fuera de la primera pantalla del
 * móvil, y lo que se mira en la puerta del súper no es la lista entera sino «¿falta
 * algo más de esto?». Para todo lo demás, «Ver todo lo que falta», que abre la
 * pantalla de listas en esa vista.
 */
const A_LA_VISTA = 3

interface PendingItemsProps {
  items: PendingItem[]
  onToggle: (id: string) => void
  /**
   * Apuntar algo en la cesta sin salir de Inicio. **Sin él no hay botón**: una
   * casa que todavía no ha creado ninguna lista no tiene dónde meterlo.
   *
   * Inicio no dejaba añadir nada (08-09-2026): se marcaba y se abría lo
   * apuntado, pero apuntar era irse a otra pantalla. Y lo que más se apunta en
   * una casa es justo esto —"se ha acabado el café"—, que costaba cuatro toques
   * desde la pantalla que más se abre.
   */
  onAdd?: () => void
  onDictar?: () => void
  /** En qué cesta cae, para decirlo en el botón. */
  cestaLabel?: string
  /**
   * La cesta cuyas cosas se ven sin desplegar: **la misma a la que apunta el `+`**
   * (la que más tiene pendiente, `cestaDestino` en `HomeView`). Se pasa y no se
   * recalcula aquí porque un empate se rompe distinto —aquí las cestas van por
   * orden alfabético— y el `+` diría «Compra» mientras se enseña «Casa».
   */
  principal?: string
}

/** El nombre de una cesta, una vez y como rótulo de su grupo. */
function RotuloDeCesta({ emoji, name }: { emoji: string | null; name: string }) {
  return (
    /* Un `h3` y no una `section` con nombre: una `section` nombrada es un landmark,
       y tres cestas serían tres regiones anidadas dentro de la de "Listas de
       casa". El `h3` ya nombra el grupo y se navega igual. */
    <h3 className="flex items-center gap-1.5 bg-surface px-4 py-1 lg:py-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">
      <span className="flex-shrink-0" aria-hidden>{emoji ?? '📋'}</span>
      <span className="min-w-0 truncate">{name}</span>
    </h3>
  )
}

function FilaDeCompra({ item, onToggle }: { item: PendingItem; onToggle: (id: string) => void }) {
  const t = useT()
  return (
    // En el móvil la fila mide lo que el botón de marcar (44 px) y nada más: con varias cosas
    // apuntadas, cada 8 px de relleno son 8 px por cosa. Desde `lg` conserva su aire.
    <li className="flex items-center gap-3 px-4 py-0 lg:py-1">
      <CircleCheck
        checked={false}
        onClick={() => onToggle(item.id)}
        ariaLabel={t.inicio.cesta.yaTeneis(item.text)}
        className="w-10"
      />
      {/* Las unidades pegadas al nombre y no como columna aparte: es
          "dos leches", no dos cosas distintas. Y solo cuando pasan de
          una, que "×1" es decir lo que ya dice la fila.

          Lo que no se pone es el total por cesta: se probó en agosto y
          se quitó el 04-08-2026 porque el número no decidía nada —que
          falten dos cosas o siete no cambia lo que haces— y pegado al
          nombre de la lista se leía como parte de él, "Casa 2". */}
      <p className="min-w-0 flex-1 font-medium text-ink text-sm leading-snug">
        {item.text}
        {item.quantity > 1 && (
          <span className="ml-1 font-bold text-muted tabular-nums">×{item.quantity}</span>
        )}
      </p>
    </li>
  )
}

/**
 * Lo que falta por comprar: **a la vista, las primeras cosas de la cesta
 * principal**, marcables, y debajo «Ver todo lo que falta», que abre Listas con
 * lo pendiente de todas agrupado por lista (27-12-2026).
 *
 * **Sin «Ir a Listas»** (28-12-2026): aquí se hacen dos cosas, ver lo que falta y apuntar (el `+` y el
 * dictado). El pie que abría Listas sin más repetía la pestaña de la barra de abajo.
 *
 * Antes plegado se enseñaban solo los nombres de las cestas ("Casa", "Compra"…):
 * decía *dónde* faltaba algo pero no *qué*, y la pregunta de la puerta del súper
 * —«¿hace falta leche?»— obligaba a desplegar. Ahora lo que falta se lee y se marca
 * sin tocar nada. El pliegue que desplegaba aquí las demás cestas se fue el
 * 27-12-2026: enseñaba lo mismo que la vista «Lo que falta» de Listas, sin dejar
 * cambiar unidades, renombrar ni mover.
 */
export const PendingItems = memo(function PendingItems({ items, onToggle, onAdd, onDictar, cestaLabel, principal }: PendingItemsProps) {
  const t = useT()
  const cestas = useMemo(() => selectPendingItemsByList(items), [items])
  const cestaPrincipal = cestas.find(c => c.id === principal) ?? cestas[0]
  const alaVista = cestaPrincipal?.items.slice(0, A_LA_VISTA) ?? []

  return (
    <HomeSection
      label={t.inicio.cesta.titulo}
      isEmpty={items.length === 0}
      emptyState={<EmptyState compact emoji="🧺" title={t.inicio.cesta.vacia} />}
      accion={(onAdd || onDictar) && (
        <span className="-my-2 -mr-2 flex items-center gap-1">
          {onDictar && (
            <button type="button" onClick={onDictar} className="flex min-h-11 items-center gap-1 rounded-xl px-2 text-left text-xs font-semibold tracking-normal text-primary-strong normal-case hover:bg-surface">
              <Mic size={16} aria-hidden />
              {t.listas.dictado.dictarCompra}
            </button>
          )}
          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              aria-label={cestaLabel ? t.inicio.cesta.apuntarEn(cestaLabel) : t.inicio.cesta.apuntarEnLaLista}
              className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink"
            >
              <Plus size={17} strokeWidth={2.6} />
            </button>
          )}
        </span>
      )}
    >
      {cestaPrincipal && (
        <div>
          <RotuloDeCesta emoji={cestaPrincipal.emoji} name={cestaPrincipal.name} />
          <ul className="divide-y divide-hairline">
            {alaVista.map(item => <FilaDeCompra key={item.id} item={item} onToggle={onToggle} />)}
          </ul>
        </div>
      )}

      {/* **«Ver todo lo que falta»** (27-12-2026) abre Listas en esa vista: todo lo pendiente de todas las listas,
          agrupado, marcable y editable. Sustituye al pliegue «Ver todas las listas», que desplegaba aquí mismo cada
          cesta sin dejar hacer nada más que marcar. Es un enlace (entra en el historial): «atrás» vuelve a Inicio.
          Se ve siempre que falte algo, también con todo a la vista: allí está lo de las demás listas y lo que no se
          puede hacer aquí (las unidades, renombrar, mover). */}
      <Link
        href={`${ROUTES.lists}?${PARAMETRO_VISTA_DE_LISTAS}=falta`}
        data-ver-lo-que-falta
        className="flex min-h-11 w-full items-center justify-center gap-1.5 border-t border-hairline px-4 text-sm font-semibold text-primary-strong transition-colors hover:bg-surface"
      >
        {t.inicio.cesta.verLoQueFalta}
        <ChevronRight size={16} strokeWidth={2.4} aria-hidden className="flex-shrink-0" />
      </Link>
    </HomeSection>
  )
})
