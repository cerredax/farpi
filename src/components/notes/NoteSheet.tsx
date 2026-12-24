'use client'

import { useState } from 'react'
import { Check, Copy, Pin } from 'lucide-react'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { Button } from '@/components/ui/Button'
import { EmojiPicker } from '@/components/ui/EmojiPicker'
import { Field } from '@/components/ui/Field'
import { SheetFooter } from '@/components/ui/SheetFooter'
import { useSheetDelete, useSheetForm } from '@/hooks/useSheetForm'
import { useT } from '@/lib/i18n/contexto'
import { validateNoteDraft } from '@/lib/validators'
import type { Note, NoteDraft } from '@/types'

// Veinticuatro iconos, tres filas de ocho, igual que en `ListSheet` y por la
// misma razón: nombran la nota de un vistazo en un índice donde todo lo demás
// es texto. Y como allí, cada línea de aquí abajo es una fila y responde a una
// pregunta: un dato que se consulta, algo de esta casa, algo de fuera. Se buscan
// recorriendo una línea, no las veinticuatro casillas. El 📶 abre porque la clave
// del wifi es la nota que más se mira; el 📝 cierra por ser el que viene puesto.
//
// Fuera lo que repetía a otro (🔌 era la misma luz que 💡, 🎒 el mismo colegio que
// 🏫, 👕 la misma talla que 📏, 🔢 lo que dice mejor 🔐) o lo que tiene su propia
// sección: 🍽️ es Comidas, 🏦 es ir al banco y eso es una tarea —el dato está en
// 💳—, y 📅 contradecía la primera frase de la sección: una nota es justo lo que
// **no** es una fecha.
const EMOJIS = [
  '📶', '🔐', '☎️', '📱', '🔑', '💳', '🧾', '📏',
  '🏠', '💡', '🚿', '🌡️', '🛠️', '📦', '🪴', '🐾',
  '🏥', '💊', '🏫', '🚌', '🚗', '🅿️', '✈️', '📝',
]

interface NoteSheetProps {
  open: boolean
  mode: 'create' | 'edit'
  initial?: Note | null
  onClose: () => void
  onSave: (draft: NoteDraft) => Promise<boolean>
  onDelete: (id: string) => void
}

function initDraft(mode: 'create' | 'edit', initial: Note | null | undefined): NoteDraft {
  if (mode === 'edit' && initial) {
    return {
      title:  initial.title,
      body:   initial.body ?? '',
      emoji:  initial.emoji ?? '📝',
      pinned: initial.pinned,
    }
  }
  return { title: '', body: '', emoji: '📝', pinned: false }
}

export function NoteSheet({ open, mode, initial, onClose, onSave, onDelete }: NoteSheetProps) {
  const t = useT().notas.sheet
  const { draft, patch, formError, firstFieldRef, submitHandler, guardando } = useSheetForm<NoteDraft>({
    open,
    initialDraft: () => initDraft(mode, initial),
    validate: validateNoteDraft,
  })
  const { handleDelete } = useSheetDelete({ initial, onDelete, onClose, alToque: true })

  const handleSubmit = submitHandler(valid => onSave(valid), onClose)

  // `null` es «sin haber pulsado»; `true`, copiado; `false`, el navegador no dejó.
  const [copiado, setCopiado] = useState<boolean | null>(null)

  /**
   * Copia lo que hay escrito en el campo, no lo guardado: si se acaba de
   * corregir la clave, es la corregida la que se quiere pegar. Sale de aquí y
   * no de la tarjeta porque la tarjeta es un botón entero y no admite otro
   * dentro (ver `NoteCard`).
   */
  async function copiar() {
    try {
      await navigator.clipboard.writeText(draft.body)
      setCopiado(true)
    } catch {
      setCopiado(false)
    }
    setTimeout(() => setCopiado(null), 2500)
  }

  return (
    <BottomSheet
      open={open}
      title={mode === 'create' ? t.nueva : t.editar}
      onClose={onClose}
      footer={
        <SheetFooter
          form="note-form"
          disabled={guardando}
          submitLabel={mode === 'create' ? t.crear : t.guardar}
          error={formError}
          onDelete={mode === 'edit'
            ? { onClick: handleDelete, idleLabel: t.eliminar }
            : undefined}
        />
      }
    >
      <form id="note-form" onSubmit={handleSubmit} className="px-5 pt-1 pb-2 space-y-5">
        {/* **Fijar es una chincheta a la derecha del título** (24-12-2026), solo el icono: era una fila entera
            (etiqueta y un chip «Arriba del todo») para un gesto de un toque. Decide dónde se lee la nota, y el
            título es de donde se empieza. Con ella puesta se tinta de marca y se rellena. Sigue en el sheet y no en la
            tarjeta: un botón no puede llevar botones dentro, y es un gesto que se hace una vez, al escribirla. */}
        <Field label={t.titulo} htmlFor="note-title">
          <div className="flex gap-2">
            <input
              id="note-title"
              ref={firstFieldRef}
              type="text"
              value={draft.title}
              onChange={e => patch({ title: e.target.value })}
              placeholder={t.tituloEjemplo}
              required
              className="field-input min-w-0 flex-1"
            />
            <button
              type="button"
              aria-pressed={draft.pinned}
              aria-label={`${t.fijar}: ${t.arribaDelTodo}`}
              title={`${t.fijar}: ${t.arribaDelTodo}`}
              onClick={() => patch({ pinned: !draft.pinned })}
              className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border transition-colors ${
                draft.pinned ? 'border-primary-strong bg-primary-strong text-white' : 'border-line bg-canvas text-muted hover:bg-surface'
              }`}
            >
              <Pin size={18} strokeWidth={2.2} fill={draft.pinned ? 'currentColor' : 'none'} aria-hidden />
            </button>
          </div>
        </Field>

        {/* El cuerpo es texto libre y nada más: sin campos, sin formato y sin
            tipos de nota. Lo que hace falta apuntar en una casa no cabe en un
            formulario —"el contador está en el rellano, llave pequeña del
            llavero azul" no es un campo—, y en cuanto hubiera que elegir entre
            "teléfono" y "contraseña" habría que decidir dónde cae el código de
            la alarma, que es las dos cosas. */}
        <Field label={t.contenido} htmlFor="note-body" hint={t.opcional}>
          <textarea
            id="note-body"
            value={draft.body}
            onChange={e => patch({ body: e.target.value })}
            rows={6}
            placeholder={t.contenidoEjemplo}
            className="field-input resize-none"
          />
          {/* Lo que se apunta en una nota es, casi siempre, algo para pegar en otro
              sitio: la clave del wifi, un teléfono, el código de la alarma. Solo al
              editar y solo si hay contenido: en una nota nueva no hay nada que
              copiar todavía. */}
          {mode === 'edit' && draft.body.trim() && (
            <Button type="button" variant="secondary" size="sm" onClick={copiar} className="gap-1.5">
              {copiado ? <Check size={14} strokeWidth={2.4} aria-hidden /> : <Copy size={14} strokeWidth={2.4} aria-hidden />}
              {copiado === null ? t.copiarContenido : copiado ? t.copiado : t.noSePudoCopiar}
            </Button>
          )}
        </Field>

        <Field label={t.icono} spacing="group">
          <EmojiPicker opciones={EMOJIS} value={draft.emoji} onChange={emoji => patch({ emoji })} />
        </Field>
      </form>
    </BottomSheet>
  )
}
