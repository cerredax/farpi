'use client'

import { ChevronDown, Mic, Plus, ShoppingBasket } from 'lucide-react'
import { memo, useMemo, useState } from 'react'
import { HomeSection } from '@/components/ui/HomeSection'
import { SectionLink } from '@/components/ui/SectionLink'
import { CircleCheck } from '@/components/ui/CircleCheck'
import { EmptyState } from '@/components/ui/EmptyState'
import { selectPendingItemsByList } from '@/lib/selectors'
import { useT } from '@/lib/i18n/contexto'
import type { PendingItem } from '@/types'

/**
 * Cuántas cosas de la cesta principal se ven sin tocar nada.
 *
 * Tres: es lo que cabe sin empujar «Lo que viene» fuera de la primera pantalla del
 * móvil, y lo que se mira en la puerta del súper no es la lista entera sino «¿falta
 * algo más de esto?». Para la lista entera está el pliegue y, detrás, la pantalla
 * de listas.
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
 * principal**; desplegado, cada lista con lo suyo debajo de su nombre.
 *
 * Antes plegado se enseñaban solo los nombres de las cestas ("Casa", "Compra"…):
 * decía *dónde* faltaba algo pero no *qué*, y la pregunta de la puerta del súper
 * —«¿hace falta leche?»— obligaba a desplegar. Ahora lo que falta se lee y se marca
 * sin tocar nada, y el pliegue dice cuánto más hay y **en qué otras listas**, que
 * era lo único que daba la versión anterior.
 *
 * Los nombres de las cestas se dicen **una vez y en un solo sitio**: la principal
 * encabeza sus filas y el pliegue nombra las demás; abierto, cada una encima de lo
 * suyo (04-09-2026). El botón del pliegue **va debajo** en los dos estados: pliegue y
 * despliegue se tocan en el mismo sitio, que no salta de arriba a abajo al abrir.
 */
export const PendingItems = memo(function PendingItems({ items, onToggle, onAdd, onDictar, cestaLabel, principal }: PendingItemsProps) {
  const t = useT()
  const [abierto, setAbierto] = useState(false)

  const cestas = useMemo(() => selectPendingItemsByList(items), [items])
  const cestaPrincipal = cestas.find(c => c.id === principal) ?? cestas[0]
  const alaVista = cestaPrincipal?.items.slice(0, A_LA_VISTA) ?? []
  const ocultas = items.length - alaVista.length
  const otras = cestas.filter(c => c.id !== cestaPrincipal?.id)

  return (
    <HomeSection
      label={t.inicio.cesta.titulo}
      icon={ShoppingBasket}
      accentColor="#D8A48F"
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
      footer={
        <SectionLink href="/lists">{t.inicio.cesta.verTodas}</SectionLink>
      }
    >
      {!abierto && cestaPrincipal && (
        <div>
          <RotuloDeCesta emoji={cestaPrincipal.emoji} name={cestaPrincipal.name} />
          <ul className="divide-y divide-hairline">
            {alaVista.map(item => <FilaDeCompra key={item.id} item={item} onToggle={onToggle} />)}
          </ul>
        </div>
      )}

      {abierto && (
        /* **Una cesta cada una, con su nombre encima** (04-09-2026). Los ítems
           iban todos seguidos en una sola lista y cada uno repetía debajo el
           nombre de la suya, así que la compra y la farmacia se leían como una
           cosa sola y "Casa" salía cinco veces. Ahora el nombre se dice una vez
           por cesta y las filas se quedan solo con lo que falta. */
        <div className="divide-y divide-hairline">
          {cestas.map(cesta => (
            <div key={cesta.id}>
              <RotuloDeCesta emoji={cesta.emoji} name={cesta.name} />
              <ul className="divide-y divide-hairline">
                {cesta.items.map(item => <FilaDeCompra key={item.id} item={item} onToggle={onToggle} />)}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* El pliegue, solo si hay algo que desplegar: con todo a la vista y ninguna
          otra cesta, el botón abriría lo mismo que ya se ve.

          **Abierto, el botón se queda solo con la flecha.** Los nombres de las
          cestas los dice cada grupo encima de lo suyo, y repetirlos aquí era la
          lista de listas dos veces. La flecha es lo único que vuelve a plegar, así
          que se queda; sin texto necesita nombre a oídas, y lo dice `aria-label`.
          Plegado lo dice su propio texto: cuántas más, y dónde. */}
      {(abierto || ocultas > 0) && (
        <button
          type="button"
          onClick={() => setAbierto(a => !a)}
          aria-expanded={abierto}
          aria-label={abierto ? t.inicio.cesta.plegar : undefined}
          className="flex min-h-11 w-full items-center gap-2 border-t border-hairline px-4 text-left transition-colors hover:bg-surface"
        >
          {!abierto && (
            <span className="flex min-w-0 flex-1 items-baseline gap-1.5 text-sm">
              <span className="flex-shrink-0 font-semibold text-ink">{t.inicio.cesta.yMas(ocultas)}</span>
              {otras.length > 0 && (
                <span className="min-w-0 truncate font-medium text-muted">· {otras.map(c => c.name).join(', ')}</span>
              )}
            </span>
          )}
          <ChevronDown
            size={16}
            strokeWidth={2.4}
            className={`ml-auto flex-shrink-0 text-muted transition-transform ${abierto ? 'rotate-180' : ''}`}
          />
        </button>
      )}
    </HomeSection>
  )
})
