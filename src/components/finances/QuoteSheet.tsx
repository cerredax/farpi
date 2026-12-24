'use client'

import { BottomSheet } from '@/components/ui/BottomSheet'
import { Field } from '@/components/ui/Field'
import { SheetFooter } from '@/components/ui/SheetFooter'
import { Suggestions } from '@/components/ui/Suggestions'
import { useSheetDelete, useSheetForm } from '@/hooks/useSheetForm'
import { QUOTE_STATUSES } from '@/lib/constants'
import { borradorDePedido } from '@/lib/quotes'
import { useT } from '@/lib/i18n/contexto'
import { validateQuoteDraft } from '@/lib/validators'
import type { Quote, QuoteDraft } from '@/types'

interface QuoteSheetProps {
  open: boolean
  initial?: Quote | null
  /** Los trabajos ya apuntados, para poder añadir otro precio al mismo. */
  titulos: string[]
  onClose: () => void
  onSave: (draft: QuoteDraft) => Promise<boolean>
  onDelete: (id: string) => void
}

function initDraft(initial: Quote | null | undefined): QuoteDraft {
  if (initial) {
    return borradorDePedido(initial)
  }
  return { title: '', provider: '', amount: '', status: 'pedido', valid_until: '', notes: '' }
}

/**
 * Apuntar un presupuesto que te han pasado.
 *
 * Lo importante del formulario está en el primer campo y en el bloque de
 * sugerencias que lleva debajo: **para qué es**. Escribirlo igual que el
 * anterior es lo único que hace que los tres presupuestos de la caldera salgan
 * juntos y se puedan comparar, así que los títulos ya usados se ofrecen para
 * tocarlos en vez de teclearlos. Aun así, la agrupación no depende de escribirlo
 * clavado: `agruparPresupuestos` compara sin tildes, sin mayúsculas y sin
 * espacios de más.
 */
export function QuoteSheet({ open, initial, titulos, onClose, onSave, onDelete }: QuoteSheetProps) {
  const t = useT()
  const textos = t.finanzas.presupuesto
  const { draft, patch, formError, firstFieldRef, submitHandler, guardando } = useSheetForm<QuoteDraft>({
    open,
    initialDraft: () => initDraft(initial),
    validate: validateQuoteDraft,
  })
  const { handleDelete } = useSheetDelete({ initial, onDelete, onClose, alToque: true })

  const handleSubmit = submitHandler(valid => onSave(valid), onClose)

  return (
    <BottomSheet
      open={open}
      title={initial ? textos.editar : textos.nuevo}
      onClose={onClose}
      footer={
        <SheetFooter
          form="quote-form"
          disabled={guardando}
          submitLabel={initial ? textos.guardar : textos.apuntar}
          error={formError}
          onDelete={initial
            ? { onClick: handleDelete, idleLabel: textos.eliminar }
            : undefined}
        />
      }
    >
      <form id="quote-form" onSubmit={handleSubmit} className="px-5 pt-1 pb-2 space-y-5">
        <Field label={textos.paraQue} htmlFor="quote-title">
          <input
            id="quote-title"
            ref={firstFieldRef}
            type="text"
            value={draft.title}
            onChange={e => patch({ title: e.target.value })}
            placeholder={textos.ejemploParaQue}
            required
            className="field-input"
          />
          <Suggestions
            values={titulos}
            onPick={titulo => patch({ title: titulo })}
            label={textos.sugerencias}
          />
        </Field>

        <Field label={textos.quien} htmlFor="quote-provider">
          <input
            id="quote-provider"
            type="text"
            value={draft.provider}
            onChange={e => patch({ provider: e.target.value })}
            placeholder={textos.ejemploQuien}
            required
            className="field-input"
          />
        </Field>

        {/* **El precio y «¿Cómo está?» en una fila, este como desplegable** (24-12-2026). Eran tres filas —el precio,
            hasta cuándo vale y una fila de chips—, y el estado casi siempre es el de por defecto (pedido): un
            desplegable dice el valor actual en una línea. Mismo patrón que «Prioridad» y «Repetición» en el
            formulario de una tarea. «Hasta cuándo vale» va debajo, solo: su etiqueta y el `(opcional)` no caben en
            media fila a 390 px y descuadraban los campos. */}
        <div className="grid grid-cols-2 gap-3">
          <Field label={textos.cuanto} htmlFor="quote-amount">
            <input
              id="quote-amount"
              type="text"
              inputMode="decimal"
              value={draft.amount}
              onChange={e => patch({ amount: e.target.value })}
              placeholder={textos.ejemploCuanto}
              required
              className="field-input"
            />
          </Field>

          <Field label={textos.comoEsta} htmlFor="quote-status">
            <select
              id="quote-status"
              value={draft.status}
              onChange={e => patch({ status: e.target.value as QuoteDraft['status'] })}
              className="field-input"
            >
              {QUOTE_STATUSES.map(estado => (
                <option key={estado.value} value={estado.value}>
                  {t.comun.estadosDePresupuesto[estado.value].nombre}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label={textos.validoHasta} htmlFor="quote-valid" hint={textos.opcional}>
          <input
            id="quote-valid"
            type="date"
            value={draft.valid_until}
            onChange={e => patch({ valid_until: e.target.value })}
            className="field-input"
          />
        </Field>

        <Field label={textos.notas} htmlFor="quote-notes" hint={textos.opcional}>
          <textarea
            id="quote-notes"
            value={draft.notes}
            onChange={e => patch({ notes: e.target.value })}
            rows={3}
            placeholder={textos.ejemploNotas}
            className="field-input resize-none"
          />
        </Field>
      </form>
    </BottomSheet>
  )
}
