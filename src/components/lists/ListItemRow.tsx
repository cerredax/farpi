'use client'

import { Minus, Plus } from 'lucide-react'
import { MAX_UNIDADES } from '@/lib/constants'
import { CircleCheck } from '@/components/ui/CircleCheck'
import { CirclePlus } from '@/components/ui/CirclePlus'
import { useT } from '@/lib/i18n/contexto'
import type { ListItem } from '@/types'

interface ListItemRowProps {
  item: ListItem
  onToggle: () => void
  onQuantity: (quantity: number) => void
  onEdit: () => void
}

/**
 * Una fila de la lista: marcar, renombrar y las unidades.
 *
 * Lo marcado no se tacha ni desaparece: no es historial de lo hecho, es el
 * catálogo de lo que compráis, a un toque de volver a hacer falta. Lo que cambia
 * entre los dos estados es la **presencia**, no la vida: lo que hace falta es una
 * tarjeta blanca con sombra y la letra fuerte; lo del catálogo va plano sobre el
 * fondo, sin sombra y con la letra más suave.
 *
 * Son tres señales y no una: la forma (tarjeta contra plano), el peso del texto y
 * el círculo (tic contra `+`). Quien no distinga un gris de un blanco tiene las
 * otras dos, y encima cada grupo va bajo su propio título.
 *
 * **La tarjeta es del grupo y no de cada fila** (27-12-2026): veinte tarjetas
 * sueltas con su borde, su sombra y 8 px entre ellas eran veinte cajas que leer
 * antes que veinte nombres. Ahora cada grupo es una superficie —blanca con sombra
 * lo que hace falta, plana lo de siempre— con una raya entre fila y fila (ver
 * `ListDetailView`), y la fila solo pone su contenido.
 *
 * El nombre parte por palabras en vez de recortarse: en una lista de casa el
 * texto **es** el dato, y "Leche entera sin lac…" no sirve de nada. Con
 * `min-w-0` no puede empujar la fila a lo ancho por larga que sea.
 *
 * **En la fila solo está lo que se hace en el súper** (09-09-2026): marcar y las
 * unidades. Mover y borrar se fueron al sheet, que se abre tocando el nombre.
 *
 * Eran cuatro objetivos en el borde derecho de cada fila —`−`, `+`, mover y la
 * papelera— separados 2 px, todos de 28, y en una lista de veinte cosas eso son
 * ochenta botones diminutos apilados justo por donde pasa el pulgar al bajar. El
 * 95 % de las veces lo que se hace aquí es marcar. Los otros dos siguen a un
 * toque de distancia y allí caben con su nombre escrito, que además dice qué
 * hacen: una papelera no distingue "quitar de lo que falta" de "borrar el ítem",
 * y las dos cosas estaban en la misma fila.
 */
export function ListItemRow({ item, onToggle, onQuantity, onEdit }: ListItemRowProps) {
  const t = useT().listas.fila
  const enCatalogo = item.completed

  return (
    <div className="flex items-center gap-2 px-2 py-1">
      {enCatalogo ? (
        <CirclePlus onClick={onToggle} ariaLabel={t.apuntarQueHaceFalta(item.text)} />
      ) : (
        <CircleCheck
          checked={false}
          onClick={onToggle}
          ariaLabel={t.yaTeneis(item.text)}
        />
      )}
      {/* El nombre abre el sheet, y **su zona es la fila entera de alto** (27-12-2026): con un nombre
          corto, «Café y leche» era un botón de 19 px de alto, justo lo que mide su renglón. Ahora llega
          a los 44 px del círculo y crece con el nombre si parte en dos líneas; a lo ancho va del
          círculo a las unidades, con los 8 px de `gap` entre medias para no pisar a ninguno. */}
      <button
        onClick={onEdit}
        className={`flex min-h-11 min-w-0 flex-1 items-center self-stretch text-left text-sm leading-snug ${
          enCatalogo ? 'font-medium text-muted' : 'font-semibold text-ink'
        }`}
      >
        <span className="min-w-0 break-words">{item.text}</span>
      </button>
      {/**
        * Las unidades, **solo en lo que hace falta**. En el catálogo no pintan
        * nada: "lo de siempre" es una lista de nombres para volver a pedir, y el
        * número es de esta compra, no del nombre.
        *
        * Van en la fila y no dentro del ítem porque se tocan en el súper, con una
        * mano y sin abrir nada. Los dos botones miden 44×44, el mínimo de toque
        * de la casa que comprueba `movil.spec.ts`.
        *
        * El menos desaparece en 1 en vez de quedarse desactivado: un botón que no
        * hace nada ocupa el mismo sitio y encima invita a pulsarlo.
        *
        * **El número va siempre, también el 1, y el botón de sumar dice «+1»**
        * (27-12-2026). Con un `+` suelto al final de la fila y sin número, se leía
        * como «apuntar otro producto» —el mismo signo que el botón de añadir de
        * arriba y que el círculo de «Lo de siempre»— y no se sabía cuántas había.
        */}
      {!enCatalogo && (
        <div className="flex flex-shrink-0 items-center gap-0.5">
          {item.quantity > 1 && (
            <button
              onClick={() => onQuantity(item.quantity - 1)}
              aria-label={t.quitarUnidad(item.text)}
              className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink"
            >
              <Minus size={14} strokeWidth={2.6} />
            </button>
          )}
          <span data-unidades className={`min-w-4 text-center text-xs font-black tabular-nums ${item.quantity > 1 ? 'text-ink' : 'text-muted'}`}>
            {item.quantity}
          </span>
          <button
            onClick={() => onQuantity(item.quantity + 1)}
            disabled={item.quantity >= MAX_UNIDADES}
            aria-label={t.anadirUnidad(item.text)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-primary-tint hover:text-primary-strong disabled:opacity-40"
          >
            <span className="flex items-center rounded-full border border-line px-1.5 py-0.5 text-[11px] font-bold leading-none">
              <Plus size={10} strokeWidth={3} aria-hidden />1
            </span>
          </button>
        </div>
      )}
    </div>
  )
}
