'use client'

import { BottomSheet } from '@/components/ui/BottomSheet'
import { Field } from '@/components/ui/Field'
import { SheetFooter } from '@/components/ui/SheetFooter'
import { Suggestions } from '@/components/ui/Suggestions'
import { PLATOS_MAS_REPETIDOS, PLATOS_SUGERIDOS } from '@/lib/constants'
import { getLocalDateString } from '@/lib/date-utils'
import { editableMealSlots, mealSlotHasCourses } from '@/lib/meal-slots'
import { borradorDeComida } from '@/lib/meals'
import { selectSuggestions } from '@/lib/selectors'
import { useSheetDelete, useSheetForm } from '@/hooks/useSheetForm'
import { validateMealDraft } from '@/lib/validators'
import { useT } from '@/lib/i18n/contexto'
import type { MealPlan, MealDraft, MealSlot } from '@/types'

interface MealSheetProps {
  open: boolean
  mode: 'create' | 'edit'
  initial?: MealPlan | null
  defaultDate?: string
  defaultSlot?: MealSlot
  /** Las franjas que la familia ve. Migración 019; nunca llega vacía. */
  slots: MealSlot[]
  occupiedSlots?: MealSlot[]
  /** Platos ya usados por la familia; de aquí salen las sugerencias. */
  historial?: string[]
  onClose: () => void
  onCreate: (draft: MealDraft) => Promise<boolean>
  onUpdate: (id: string, draft: MealDraft) => Promise<boolean>
  onDelete: (id: string) => void
}

/**
 * La franja preseleccionada al crear. Era siempre la comida, y sigue siéndolo
 * mientras se vea: es la que más se apunta. Si la familia la ha ocultado se coge
 * la primera visible, porque preseleccionar un chip que no está en pantalla deja
 * el formulario diciendo una cosa y guardando otra.
 */
function slotPorDefecto(visibles: MealSlot[], pedida?: MealSlot): MealSlot {
  if (pedida && visibles.includes(pedida)) return pedida
  if (visibles.includes('lunch')) return 'lunch'
  return visibles[0]
}

function initDraft(
  mode: 'create' | 'edit',
  initial: MealPlan | null | undefined,
  visibles: MealSlot[],
  defaultDate?: string,
  defaultSlot?: MealSlot,
): MealDraft {
  if (mode === 'edit' && initial) {
    return borradorDeComida(initial)
  }
  return {
    date: defaultDate ?? getLocalDateString(),
    slot: slotPorDefecto(visibles, defaultSlot),
    name: '',
    second_course: '',
    dessert: '',
    notes: '',
  }
}

/** Las clases van literales: Tailwind no ve una clase construida en tiempo de ejecución. */
const COLUMNAS_FRANJA: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  // Cinco chips en una fila a 390 px no caben: con el comedor encendido pasan a
  // tres arriba y dos abajo, que es lo que entra sin apretar el texto.
  5: 'grid-cols-3',
}

export function MealSheet({
  open,
  mode,
  initial,
  defaultDate,
  defaultSlot,
  slots,
  occupiedSlots = [],
  historial = [],
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: MealSheetProps) {
  // Al editar se añade la franja de la propia comida aunque esté oculta: si no,
  // una merienda apuntada antes de ocultar la merienda no se podría ni abrir.
  const franjas = editableMealSlots(slots, mode === 'edit' ? initial?.slot : undefined)

  const { draft, patch, formError, firstFieldRef, submitHandler, guardando } = useSheetForm<MealDraft>({
    open,
    initialDraft: () => initDraft(mode, initial, franjas.map(f => f.key), defaultDate, defaultSlot),
    validate: validateMealDraft,
  })
  const { handleDelete } = useSheetDelete({ initial, onDelete, onClose, alToque: true })
  const diccionario = useT()
  const t = diccionario.comidas.mealSheet

  // El campo "Plato" hace de buscador del recetario: lo que se teclea filtra los
  // platos ya cocinados. Con tope de 5 no se veía como tal —salían siempre los
  // mismos y había que reescribir el resto—, así que aquí se abre el catálogo
  // entero y el bloque pasa a ser scrollable. **Pero sin teclear nada no salen chips**: los más repetidos van
  // **en un desplegable** (`PLATOS_MAS_REPETIDOS`), que dice una línea y no una lista a la vista (24-12-2026).
  const buscando = draft.name.trim().length > 0
  const sugerencias = selectSuggestions(historial, draft.name, buscando ? PLATOS_SUGERIDOS : PLATOS_MAS_REPETIDOS)

  // El comedor y la comida se apuntan por platos; un desayuno, con uno solo.
  const porPlatos = mealSlotHasCourses(draft.slot)

  /**
   * Cambiar de franja a una que no lleva platos vacía el segundo y el postre.
   * Si se quedaran puestos, el formulario diría «Tostadas» y guardaría además un
   * segundo que ya no se ve en ninguna parte.
   */
  function cambiarFranja(slot: MealSlot) {
    patch(mealSlotHasCourses(slot) ? { slot } : { slot, second_course: '', dessert: '' })
  }

  const handleSubmit = submitHandler(valid => mode === 'create'
    ? onCreate(valid)
    : initial ? onUpdate(initial.id, valid) : false, onClose)

  return (
    <BottomSheet
      open={open}
      title={mode === 'create' ? t.anadirComida : t.editarComida}
      onClose={onClose}
      footer={
        <SheetFooter
          form="meal-form"
          disabled={guardando}
          submitLabel={mode === 'create' ? t.guardarComida : t.guardarCambios}
          error={formError}
          onDelete={mode === 'edit'
            ? { onClick: handleDelete, idleLabel: t.eliminarComida }
            : undefined}
        />
      }
    >
      <form id="meal-form" onSubmit={handleSubmit} className="px-5 pt-1 pb-2 space-y-5">
        <Field label={t.fecha} htmlFor="meal-date">
          <input
            id="meal-date"
            type="date"
            value={draft.date}
            onChange={e => patch({ date: e.target.value })}
            required
            className="field-input"
          />
        </Field>

        <Field label={t.franja} spacing="group">
          <div className={`grid gap-2 ${COLUMNAS_FRANJA[franjas.length] ?? 'grid-cols-4'}`}>
            {franjas.map(slot => {
              const occupied = mode === 'create' && occupiedSlots.includes(slot.key)
              const selected = draft.slot === slot.key
              return (
                <button
                  key={slot.key}
                  type="button"
                  onClick={() => cambiarFranja(slot.key)}
                  className={`py-2.5 rounded-xl text-center transition-colors flex flex-col items-center gap-1 relative ${selected ? 'bg-primary-strong text-white' : 'bg-canvas text-muted hover:bg-surface'}`}
                >
                  <span className="text-base">{slot.emoji}</span>
                  <span className="text-[11px] font-bold">{diccionario.comun.franjas[slot.key]}</span>
                  {occupied && (
                    <span className={`absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full ${selected ? 'bg-white/70' : 'bg-accent-strong'}`} />
                  )}
                </button>
              )
            })}
          </div>
          {mode === 'create' && occupiedSlots.includes(draft.slot) && (
            <p className="text-[11px] text-accent-strong font-semibold flex items-center gap-1">
              <span>↻</span> {t.yaTienePlato}
            </p>
          )}
        </Field>

        <Field label={porPlatos ? t.primerPlato : t.plato} htmlFor="meal-name">
          <input
            id="meal-name"
            ref={firstFieldRef}
            type="text"
            value={draft.name}
            onChange={e => patch({ name: e.target.value })}
            placeholder={t.buscaUnPlato}
            required
            className="field-input"
          />
          {buscando ? (
            <Suggestions
              values={sugerencias}
              onPick={name => patch({ name })}
              scroll
              label={t.yaLoHabeisHecho(sugerencias.length)}
            />
          ) : sugerencias.length > 0 && (
            // El desplegable arranca siempre en su rótulo: elegir un plato lo escribe en el campo y vuelve a él.
            <select
              aria-label={t.losQueMasRepetis}
              value=""
              onChange={e => patch({ name: e.target.value })}
              className="field-input"
            >
              <option value="">{t.losQueMasRepetis}</option>
              {sugerencias.map(plato => (
                <option key={plato} value={plato}>{plato}</option>
              ))}
            </select>
          )}
          {buscando && sugerencias.length === 0 && historial.length > 0 && (
            <p className="text-[11px] text-muted">{t.platoNuevo}</p>
          )}
        </Field>

        {porPlatos && (
          <>
            <Field label={t.segundoPlato} htmlFor="meal-second" hint={t.opcional}>
              <input
                id="meal-second"
                type="text"
                value={draft.second_course}
                onChange={e => patch({ second_course: e.target.value })}
                placeholder={t.ejemploSegundo}
                className="field-input"
              />
            </Field>

            <Field label={t.postre} htmlFor="meal-dessert" hint={t.opcional}>
              <input
                id="meal-dessert"
                type="text"
                value={draft.dessert}
                onChange={e => patch({ dessert: e.target.value })}
                placeholder={t.ejemploPostre}
                className="field-input"
              />
            </Field>
          </>
        )}

        <Field label={t.notas} htmlFor="meal-notes" hint={t.opcional}>
          <input
            id="meal-notes"
            type="text"
            value={draft.notes}
            onChange={e => patch({ notes: e.target.value })}
            placeholder={t.ejemploNotas}
            className="field-input"
          />
        </Field>
      </form>
    </BottomSheet>
  )
}
