'use client'

import { Share2 } from 'lucide-react'
import { selectListItemGroups } from '@/lib/selectors'
import { listasParaCompartir } from '@/lib/text'
import { useIsClient } from '@/hooks/useIsClient'
import { useT } from '@/lib/i18n/contexto'
import type { List, ListItem } from '@/types'

/**
 * Manda lo que falta **de todas las listas** al chat que elija quien pulsa, desde la cabecera de Listas.
 *
 * Se compartía desde dentro de cada lista (hasta el 24-12-2026), y eso obligaba a abrirlas y a mandar un
 * mensaje por cada una: la compra de una casa no se reparte en tres chats. Ahora es un solo gesto en la
 * pantalla de Listas y un solo mensaje, con cada lista bajo su nombre.
 *
 * **Se pregunta en el cliente** si el navegador sabe compartir (`navigator.share` está en los móviles, que
 * es donde importa: quien va al súper sin cuenta —el abuelo, el amigo que pasa por allí— recibe la lista en
 * su chat y no hay nada que instalar). En el servidor no hay `navigator`, y pintar el botón siempre para que
 * no haga nada en un portátil sería peor que no tenerlo. Y solo si hay algo que mandar: una compra al día
 * no es un encargo.
 *
 * Sin `catch` que avise: cancelar el diálogo del sistema **rechaza la promesa** igual que un fallo de
 * verdad, así que un aviso de error saltaría cada vez que alguien se arrepiente. No hay nada a medias.
 */
export function CompartirListas({ lists, items }: { lists: List[]; items: ListItem[] }) {
  const t = useT().listas.vista
  const enElNavegador = useIsClient()

  const texto = listasParaCompartir(lists.map(list => ({
    nombre: list.name,
    emoji: list.emoji,
    pendientes: selectListItemGroups(items.filter(item => item.list_id === list.id)).pending,
  })))

  if (!enElNavegador || typeof navigator === 'undefined' || !navigator.share || !texto) return null

  async function compartir() {
    try {
      await navigator.share({ title: t.compartirTitulo, text: texto })
    } catch {
      // Cancelado, o el navegador no ha querido. No hay nada que contar.
    }
  }

  return (
    <button
      type="button"
      onClick={compartir}
      aria-label={t.compartir}
      title={t.compartir}
      className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:bg-surface"
    >
      <Share2 size={18} strokeWidth={2.2} aria-hidden />
    </button>
  )
}
