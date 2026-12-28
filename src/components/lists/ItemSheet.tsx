'use client'

import { FolderInput } from 'lucide-react'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { Field } from '@/components/ui/Field'
import { SelectChip } from '@/components/ui/SelectChip'
import { SheetFooter } from '@/components/ui/SheetFooter'
import { Suggestions } from '@/components/ui/Suggestions'
import { BotonMicrofono, ErrorDeDictado } from '@/components/ui/BotonMicrofono'
import { useSheetDelete, useSheetForm } from '@/hooks/useSheetForm'
import { selectSuggestions } from '@/lib/selectors'
import { validateListItemDraft } from '@/lib/validators'
import { useT } from '@/lib/i18n/contexto'
import type { List, ListItem, ListItemDraft } from '@/types'
import { PropuestaDeItems, useDictarItems } from './useDictarItems'

interface ItemSheetProps {
  open: boolean
  mode: 'create' | 'edit'
  initial?: ListItem | null
  /** Ítems ya apuntados por la familia; de aquí salen las sugerencias. */
  historial?: string[]
  /**
   * El título del sheet, cuando hay que decir **en qué lista** cae lo que se
   * apunta. Dentro de una lista sobra —ya se está mirando—, pero desde Inicio
   * el sheet aparece encima de la pantalla de hoy y "Añadir ítem" no dice a
   * dónde va.
   */
  titulo?: string
  /** Una línea bajo el título que explica a qué lista va (desde Inicio, «Va a Compra, la lista con…»). */
  aviso?: string
  listaPorDefecto?: string
  /**
   * **Elegir en qué lista** se apunta (27-12-2026), solo al crear: desde «Lo que falta» no hay una lista abierta
   * delante. `listaPorDefecto` es la elegida y `onDestino` la cambia; con una sola lista no se pinta el selector.
   */
  destinos?: List[]
  onDestino?: (listId: string) => void
  /**
   * Mandar el ítem a otra lista. **Sin él no hay botón**: con una sola lista no
   * hay a dónde mover, y desde Inicio esto se abre solo para apuntar.
   *
   * Vive aquí desde el 09-09-2026. Estaba en la propia fila, junto a la papelera
   * y a los dos botones de las unidades: cuatro objetivos de 28 px a 2 px unos
   * de otros en el borde por donde pasa el pulgar. Aquí cabe con su nombre
   * escrito, que además dice lo que hace.
   */
  onMove?: () => void
  onClose: () => void
  onCreate: (draft: ListItemDraft) => Promise<boolean>
  onUpdate: (id: string, draft: ListItemDraft) => Promise<boolean>
  onDelete: (id: string) => void
}

// Sin `list_id`: aquí solo se renombra. Mover es cosa del MoveItemSheet, y
// mandar la lista en cada edición obligaría a este formulario a saber en cuál
// está el ítem para no moverlo a ninguna parte.
function initDraft(mode: 'create' | 'edit', initial: ListItem | null | undefined): ListItemDraft {
  return { text: mode === 'edit' && initial ? initial.text : '' }
}

export function ItemSheet({ open, mode, initial, historial = [], titulo, aviso, listaPorDefecto, destinos, onDestino, onMove, onClose, onCreate, onUpdate, onDelete }: ItemSheetProps) {
  const { draft, patch, formError, firstFieldRef, submitHandler, guardando } = useSheetForm<ListItemDraft>({
    open,
    initialDraft: () => initDraft(mode, initial),
    validate: validateListItemDraft,
  })
  const { handleDelete } = useSheetDelete({ initial, onDelete, onClose, alToque: true })
  const textos = useT().listas
  const t = textos.itemSheet

  const sugerencias = selectSuggestions(historial, draft.text)

  // Lo dictado no pasa por el campo de texto: se enseña aparte, partido en ítems y
  // con su lista, y se guarda al confirmar. Un ítem escrito a mano sigue siendo uno.
  const dictadoDeLista = useDictarItems(listaPorDefecto, onClose)
  const { dictado, guardando: dictadoGuardando } = dictadoDeLista

  function cerrar() {
    if (dictadoGuardando) return
    dictadoDeLista.descartar()
    onClose()
  }

  // Si alguien borra la lista mientras se escribe, conservar el texto y pedir
  // una elección explícita, incluso si solo queda una lista.
  const faltaDestino = mode === 'create' && !!destinos && !listaPorDefecto
  const handleSubmit = submitHandler(valid => dictadoGuardando || faltaDestino ? false : mode === 'create'
    ? onCreate(valid)
    : initial ? onUpdate(initial.id, valid) : false, cerrar)

  return (
    <BottomSheet
      open={open}
      title={titulo ?? (mode === 'create' ? t.anadirItem : t.editarItem)}
      onClose={cerrar}
      footer={
        <SheetFooter
          form="item-form"
          disabled={guardando || dictadoGuardando}
          submitLabel={mode === 'create' ? t.anadir : t.guardar}
          error={faltaDestino ? textos.dictado.listaNoDisponible : formError}
          onDelete={mode === 'edit'
            ? { onClick: handleDelete, idleLabel: t.eliminarItem }
            : undefined}
        />
      }
    >
      <form id="item-form" onSubmit={handleSubmit} className="px-5 pt-1 pb-2 space-y-4">
        {aviso && <p data-aviso-destino className="text-sm text-muted">{aviso}</p>}
        <Field label={t.item} htmlFor="item-text">
          {/* **El micro va en la fila del ítem**, a su derecha (24-12-2026), como en el título de un plan: era un botón
              suelto debajo del campo y de las sugerencias, y gastaba una fila entera del formulario. */}
          <div className="flex gap-2">
            <input
              id="item-text"
              ref={firstFieldRef}
              type="text"
              value={draft.text}
              onChange={e => patch({ text: e.target.value })}
              placeholder={t.ejemplo}
              required
              className="field-input min-w-0 flex-1"
            />
            {mode === 'create' && dictado.soportado && <BotonMicrofono dictado={dictado} disabled={dictadoGuardando} />}
          </div>
          <Suggestions
            values={sugerencias}
            onPick={text => patch({ text })}
            label={draft.text.trim() ? t.coincidencias : t.losQueMasApuntais}
          />
        </Field>

        {mode === 'create' && destinos && (destinos.length > 1 || faltaDestino && destinos.length > 0) && onDestino && (
          <div className="space-y-2">
            <p id="item-destino" className="field-label">{t.enQueLista}</p>
            <div role="group" aria-labelledby="item-destino" data-destinos className="flex flex-wrap gap-2">
              {destinos.map(lista => (
                <SelectChip key={lista.id} selected={lista.id === listaPorDefecto} onClick={() => onDestino(lista.id)} conEstado>
                  <span aria-hidden>{lista.emoji ?? '📋'}</span>
                  <span className="max-w-40 truncate">{lista.name}</span>
                </SelectChip>
              ))}
            </div>
          </div>
        )}

        {/* Dictar solo al apuntar algo nuevo; sin soporte, el botón no se pinta (está en la fila del ítem). */}
        {mode === 'create' && dictado.soportado && (
          <div className="space-y-2">
            <ErrorDeDictado dictado={dictado} />
            <PropuestaDeItems dictado={dictadoDeLista} />
          </div>
        )}

        {/* Fuera del `SheetFooter`, que es solo para guardar y borrar: mover no
            es ninguna de las dos: es llevarse el ítem a otro sitio tal cual. */}
        {mode === 'edit' && onMove && (
          <button
            type="button"
            onClick={onMove}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-canvas text-sm font-semibold text-ink transition-colors hover:bg-surface"
          >
            <FolderInput size={15} strokeWidth={2.2} aria-hidden />
            {t.moverAOtraLista}
          </button>
        )}
      </form>
    </BottomSheet>
  )
}
