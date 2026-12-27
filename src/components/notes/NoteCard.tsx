'use client'

import { useState } from 'react'
import { Check, Copy, Pencil, Pin } from 'lucide-react'
import { useT } from '@/lib/i18n/contexto'
import type { Note } from '@/types'

interface NoteCardProps {
  note: Note
  onEdit: () => void
}

/** Desde dónde una nota no cabe en la tarjeta (las seis líneas del corte) y se ofrece verla entera. */
function esLarga(cuerpo: string): boolean {
  return cuerpo.split('\n').length > 6 || cuerpo.length > 240
}

/**
 * Una nota en el índice.
 *
 * **Se lee entera desde aquí**, y esa es la diferencia con `DocCard`, que se le
 * parece. Un documento es un archivo que hay que abrir; una nota es su propio
 * contenido, y obligar a tocar para ver el teléfono del pediatra convertiría en
 * dos gestos lo que tiene que ser cero. Por eso el cuerpo se pinta en la
 * tarjeta, con los saltos de línea que le pusieron (`whitespace-pre-wrap`): una
 * lista de tres teléfonos escrita en tres líneas se lee en tres líneas.
 *
 * El corte a seis líneas es el tope para que una nota larga no empuje a las
 * demás fuera de la pantalla; la que no cabe se despliega con «Ver entera».
 *
 * **Sin fecha.** La tarjeta llevaba el `updated_at` al pie y no contestaba nada:
 * una nota no vence ni llega tarde, y «8 sept 2026» debajo de la clave del wifi
 * es una línea más en un índice que se lee de un vistazo.
 *
 * **Ya no es un botón entero** (27-12-2026). Tocar en cualquier sitio abría el
 * formulario de edición, así que copiar la clave del wifi era entrar a editarla
 * —con el teclado encima— y el texto, dentro de un botón, no se podía seleccionar
 * en el móvil. Ahora la tarjeta se lee y se selecciona, y debajo van «Copiar» y
 * «Editar», cada uno con su nombre. Fijar sigue marcándose al escribirla.
 */
export function NoteCard({ note, onEdit }: NoteCardProps) {
  const t = useT().notas
  const [entera, setEntera] = useState(false)
  const [copiada, setCopiada] = useState<boolean | null>(null)
  const larga = !!note.body && esLarga(note.body)

  async function copiar() {
    try {
      await navigator.clipboard.writeText(note.body?.trim() ? note.body : note.title)
      setCopiada(true)
    } catch {
      setCopiada(false)
    }
    setTimeout(() => setCopiada(null), 2500)
  }

  return (
    <article
      aria-label={note.title}
      className="flex w-full flex-col gap-2 rounded-2xl border border-line bg-white px-4 pt-3.5 pb-1 shadow-sm"
    >
      <div className="flex w-full items-start gap-2">
        {note.emoji && (
          <span className="flex-shrink-0 text-lg leading-tight" aria-hidden>{note.emoji}</span>
        )}
        {/* Lo escrito por la familia no se traduce —ni por la app ni por el
            traductor del navegador, que le cambiaría la clave del wifi—, y el
            recorrido en inglés (`idioma-recorrido.spec.ts`) tampoco lo cuenta
            como interfaz: para eso es `translate="no"`. */}
        <p translate="no" className="min-w-0 flex-1 text-sm font-bold leading-tight text-ink">{note.title}</p>
        {/* La chincheta y no una etiqueta con la palabra: es la única marca de
            la tarjeta, así que no compite con nada. El `role="img"` va con el
            `aria-label`: un `<svg>` suelto no tiene rol de imagen en todos los
            lectores de pantalla. */}
        {note.pinned && (
          <Pin size={14} strokeWidth={2.4} className="mt-0.5 flex-shrink-0 text-primary-strong" role="img" aria-label={t.fijada} />
        )}
      </div>

      {/* El texto es lo que se viene a leer: a 14 px y en tinta, no a 12 en gris como un dato de al lado. */}
      {note.body && (
        <p translate="no" className={`${entera ? '' : 'line-clamp-6'} select-text whitespace-pre-wrap break-words text-sm leading-relaxed text-ink`}>
          {note.body}
        </p>
      )}

      <div className="-mx-2 flex flex-wrap items-center justify-end gap-1">
        {larga && (
          <button
            type="button"
            onClick={() => setEntera(v => !v)}
            aria-expanded={entera}
            className="mr-auto inline-flex min-h-11 items-center rounded-xl px-2 text-xs font-semibold text-primary-strong hover:bg-primary-tint"
          >
            {entera ? t.tarjeta.verMenos : t.tarjeta.verEntera}
          </button>
        )}
        <button
          type="button"
          onClick={copiar}
          aria-label={copiada === null ? t.tarjeta.copiarLaNota(note.title) : undefined}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-muted hover:bg-canvas hover:text-ink"
        >
          {copiada ? <Check size={14} strokeWidth={2.4} aria-hidden /> : <Copy size={14} strokeWidth={2.4} aria-hidden />}
          <span aria-live="polite">{copiada === null ? t.tarjeta.copiar : copiada ? t.tarjeta.copiada : t.tarjeta.noSePudoCopiar}</span>
        </button>
        <button
          type="button"
          onClick={onEdit}
          aria-label={t.tarjeta.editarLaNota(note.title)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-primary-strong hover:bg-primary-tint"
        >
          <Pencil size={14} strokeWidth={2.4} aria-hidden />
          {t.tarjeta.editar}
        </button>
      </div>
    </article>
  )
}
