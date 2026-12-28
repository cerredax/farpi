'use client'

import { useState, useRef } from 'react'
import { Upload, ExternalLink, Loader2 } from 'lucide-react'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { AssigneePicker } from '@/components/ui/AssigneePicker'
import { Field } from '@/components/ui/Field'
import { SheetFooter } from '@/components/ui/SheetFooter'
import { ConfirmDeleteBody, ConfirmDeleteFooter } from '@/components/ui/ConfirmDelete'
import type { Child, Document, DocumentDraft, DocMimeType, FamilyMember, StorageConnection } from '@/types'
import { CategoryChip } from './CategoryChip'
import { ConnectStorage } from './ConnectStorage'
import { useAbrirDocumento } from './useAbrirDocumento'
import { FileTypeIcon } from './FileTypeIcon'
import { DOC_CATEGORIES, MAX_DOC_SIZE, VALID_MIME_TYPES } from '@/lib/constants'
import { etiquetaDeTipo, formatFileSize } from '@/lib/text'
import { guardaBorrador, recuperaBorrador } from '@/lib/borrador-documento'
import { validateDocumentFile } from '@/lib/validators'
import { useSheetDeleteDialog, useSheetForm } from '@/hooks/useSheetForm'
import { useT } from '@/lib/i18n/contexto'

const EMPTY_DRAFT: DocumentDraft = {
  name: '',
  description: '',
  category: 'otros',
  child_id: null,
  member_id: null,
  mime_type: 'application/pdf',
  size_bytes: 0,
  expires_on: '',
}

function initDraft(mode: 'create' | 'edit', initial: Document | null | undefined): DocumentDraft {
  if (mode === 'edit' && initial) {
    return {
      name:        initial.name,
      description: initial.description ?? '',
      category:    initial.category ?? 'otros',
      child_id:    initial.child_id,
      member_id:   initial.member_id,
      mime_type:   initial.mime_type,
      size_bytes:  initial.size_bytes,
      expires_on:  initial.expires_on ?? '',
    }
  }
  return { ...EMPTY_DRAFT }
}

interface DocSheetProps {
  open: boolean
  mode: 'create' | 'edit'
  initial?: Document | null
  kids: Child[]
  members: FamilyMember[]
  onClose: () => void
  /** Devuelve si se guardó. El sheet no se cierra hasta saberlo. */
  onSave: (draft: DocumentDraft) => Promise<boolean>
  /** `tambienArchivo`: además a la papelera de su Drive. Solo se ofrece si `esMio`, y el servidor lo comprueba. */
  onDelete?: (id: string, opciones?: { tambienArchivo?: boolean }) => void
  /** Si el archivo está en el Drive de quien mira: solo entonces se ofrece borrarlo también de ahí. */
  esMio?: boolean
  onOpenFile?: (doc: Document) => Promise<string>
  /** `null` mientras no se sabe: se da por conectada y no se estorba. */
  conexion?: StorageConnection | null
  connectUrl?: string | null
}

export function DocSheet({ open, mode, initial, kids, members, onClose, onSave, onDelete, esMio = false, onOpenFile, conexion = null, connectUrl = null }: DocSheetProps) {
  const tt = useT()
  const t = tt.documentos.sheet
  const { draft, setDraft, patch, formError, setFormError, firstFieldRef, submitHandler } = useSheetForm<DocumentDraft>({
    open,
    initialDraft: () => initDraft(mode, initial),
    validate: d => (d.name.trim() ? null : t.nombreObligatorio),
  })
  /**
   * **Borrar pregunta en el propio sheet** (28-12-2026), y no con el doble toque de antes: lo que se borra no
   * está en pantalla. Cualquiera puede quitar la ficha de Farpi; borrar el archivo es de su dueño y se pide
   * aparte, con su nombre escrito. Antes el doble toque quitaba la ficha **y** el archivo del Drive de quien lo
   * subió, fuera quien fuera quien pulsaba, y sin decirlo.
   */
  const { preguntando, preguntar, cancelar, confirmar } = useSheetDeleteDialog({
    open,
    initial,
    onDelete: id => onDelete?.(id),
    onClose,
  })
  function borrarTambienArchivo() {
    if (!initial) return
    onDelete?.(initial.id, { tambienArchivo: true })
    cancelar()
    onClose()
  }
  const [fileName, setFileName] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  const { abrir, abriendo: opening, error: openError, limpiarError } = useAbrirDocumento(onOpenFile, t.noSeAbrio)
  const [guardando, setGuardando] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  // Lo que `useSheetForm` no lleva: el archivo elegido y los avisos del campo.
  // Al crear, la vista reutiliza siempre la misma `key`, así que el sheet no se
  // remonta entre altas: cerrarlo sin guardar dejaba el archivo anterior puesto
  // —y su error— en el siguiente alta, con el resto del formulario ya en blanco.
  // Es el mismo ajuste en render que hace el draft, y por lo mismo.
  const [abiertoAntes, setAbiertoAntes] = useState(open)
  if (open !== abiertoAntes) {
    setAbiertoAntes(open)
    if (open) {
      setFileName('')
      setSelectedFile(null)
      setFileError('')
      limpiarError()
      // Y lo que se estuviera escribiendo cuando se fue a dar permiso a Google,
      // si es que se fue: `recuperaBorrador` devuelve `null` y se lleva lo
      // guardado, así que un alta normal no nota nada.
      const aMedias = mode === 'create' ? recuperaBorrador() : null
      if (aMedias) setDraft(d => ({ ...d, ...aMedias }))
    }
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    // El input se vacía siempre: si no, volver a elegir **el mismo** archivo tras
    // un error no dispara `change` y el toque no hace nada.
    e.target.value = ''
    if (!file) return
    const validation = validateDocumentFile(file)
    if (!validation.ok) {
      // Y se suelta el que hubiera: dejar en pantalla un archivo válido con un
      // error debajo cuenta dos cosas distintas del mismo campo, y la buena ya
      // no se puede guardar.
      setSelectedFile(null)
      setFileName('')
      setFileError(validation.message)
      return
    }
    setFileError('')
    setSelectedFile(file)
    setFileName(file.name)
    setDraft(d => ({
      ...d,
      name: d.name || file.name.replace(/\.[^/.]+$/, ''),
      mime_type: file.type as DocMimeType,
      size_bytes: file.size,
    }))
  }

  /**
   * Hay que conectar antes de poder subir. **Solo al crear.**
   *
   * Editar la ficha de un papel ya guardado es cambiar una fila de la base: el
   * archivo sigue en el Drive de quien lo subió y nadie lo toca. Sin el `mode`,
   * una conexión caída apagaba también el botón de guardar del sheet de edición,
   * donde no se pinta el cartel de conectar: no se podía corregir una fecha de
   * caducidad ni un nombre, y la pantalla no decía por qué.
   *
   * Mientras la respuesta no ha llegado (`null`) se da por buena la conexión y se
   * enseña el selector de archivo de siempre: quien ya está conectado —que va a
   * ser el caso normal— no ve ni un parpadeo, y en el caso raro de que no lo
   * esté, la subida falla con el mensaje del servidor. Al revés, todo el mundo
   * vería un aviso de conectar durante medio segundo cada vez que abre el sheet.
   */
  const faltaConectar =
    mode === 'create' && !!conexion && !conexion.conectada && !conexion.demo && !!connectUrl

  /**
   * Guardar, y **no cerrar hasta que esté guardado de verdad**.
   *
   * Antes se llamaba a `onSave` y se cerraba en la misma línea, sin esperar. Con
   * los archivos en Drive eso dejaba lo peor de los dos mundos: el sheet
   * desaparecía al instante, el archivo seguía subiendo en segundo plano —hasta
   * 20 MB, que por datos móviles no es un parpadeo— y si se cortaba, el aviso de
   * error llegaba a una pantalla donde ya no había ni borrador ni archivo
   * elegido. Había que volver a teclear el nombre, la categoría, de quién es y
   * la caducidad, y volver a buscar el archivo.
   *
   * Esperando, el fallo llega donde se puede resolver: el sheet sigue abierto
   * tal cual estaba y reintentar es pulsar otra vez. El aviso lo pone
   * `SaveStatus`, que es el único sitio que cuenta lo que no se ha guardado.
   */
  const handleSubmit = submitHandler(async valid => {
    // El botón está deshabilitado mientras se guarda, pero un Enter en un campo
    // envía el formulario igual: sin esta guarda se subiría el archivo dos veces.
    if (guardando) return
    // Lo que falta se cuenta al pulsar, porque el botón ya no se apaga por un
    // campo vacío: apagado sin explicación no dice qué falta. El de conectar va
    // al pie —donde `SheetFooter` lo anuncia con `role="alert"`— porque en esa
    // rama el hueco del archivo lo ocupa el cartel de `ConnectStorage` y el
    // mensaje del campo no llegaría a pintarse.
    if (faltaConectar) {
      setFormError(t.conectaParaSubir)
      return
    }
    // El archivo que no vale ya lo dice el campo: repetirlo aquí lo taparía con
    // un «selecciona un archivo» que no es lo que pasa.
    if (fileError) return
    if (mode === 'create' && !selectedFile) {
      setFileError(t.seleccionaArchivo)
      return
    }

    setGuardando(true)
    const guardado = await onSave({ ...valid, file: selectedFile ?? undefined })
    setGuardando(false)
    if (!guardado) return
    // Sin limpiar nada: lo hace la próxima apertura, y así el formulario no
    // parpadea en blanco durante los 300 ms que tarda el sheet en cerrarse.
    onClose()
  })

  function handleOpen() {
    if (initial) void abrir(initial)
  }

  return (
    <BottomSheet
      open={open}
      title={preguntando ? t.eliminar : mode === 'create' ? t.anadir : t.editar}
      onClose={preguntando ? cancelar : onClose}
      footer={preguntando ? (
        <ConfirmDeleteFooter
          confirmLabel={t.quitarDeFarpi}
          onConfirm={confirmar}
          onCancel={cancelar}
          masFuerte={esMio ? { label: t.eliminarTambienDeDrive, onClick: borrarTambienArchivo } : undefined}
        />
      ) : (
        <SheetFooter
          form="doc-form"
          submitLabel={
            guardando
              // Al crear se está subiendo el archivo y puede tardar; al editar
              // solo se cambia la ficha, que es una fila.
              ? (mode === 'create' ? t.subiendo : t.guardando)
              : (mode === 'create' ? t.guardarDocumento : t.guardarCambios)
          }
          error={formError}
          disabled={guardando}
          onDelete={mode === 'edit' && onDelete ? { onClick: preguntar, idleLabel: t.eliminar } : undefined}
        />
      )}
    >
      {preguntando ? (
        <ConfirmDeleteBody>
          <p>
            <strong translate="no" className="text-ink">{initial?.name}</strong>{t.seQuitaLaFicha}
          </p>
          <p>
            {!initial?.storage_owner ? t.soloQuedaLaFicha : esMio ? t.archivoTuyo : t.archivoDeOtro}
          </p>
        </ConfirmDeleteBody>
      ) : (
      <form id="doc-form" onSubmit={handleSubmit} className="px-5 pt-1 pb-2 space-y-5">
        <Field label={t.archivo} spacing="group">
          {faltaConectar && conexion ? (
            <ConnectStorage
              conexion={conexion}
              connectUrl={connectUrl}
              onIrAConectar={() => guardaBorrador(draft)}
            />
          ) : mode === 'create' ? (
            <>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full flex items-center gap-3 bg-canvas border-2 border-dashed border-line-strong rounded-xl px-4 py-3 hover:border-primary-strong hover:bg-primary-tint transition-colors text-left"
              >
                <Upload size={18} className="text-primary-strong flex-shrink-0" />
                <span className="text-sm text-muted truncate flex-1">
                  {fileName || t.seleccionarArchivo}
                </span>
              </button>
              {/* Los tipos y el límite salen de donde ya están escritos: el
                  `accept` del navegador y el aviso de debajo decían a mano lo
                  mismo que `validateDocumentFile` comprueba, así que subir el
                  tope dejaba mintiendo a los dos. */}
              <input ref={fileRef} type="file" accept={VALID_MIME_TYPES.join(',')} className="hidden" onChange={handleFile} />
              {fileError
                ? <p className="text-xs text-danger-strong font-semibold">{fileError}</p>
                : <p className="text-xs text-muted">{t.tiposAdmitidos(MAX_DOC_SIZE / 1024 / 1024)}</p>
              }
            </>
          ) : (
            /* En edición: mostrar info del archivo actual + abrir */
            <>
              <div className="flex items-center gap-3 bg-canvas border border-line rounded-xl px-4 py-3">
                <FileTypeIcon mime={draft.mime_type} />
                {/* El tipo y el tamaño, que es lo que se sabe del archivo. Aquí
                    iba su nombre, sacado de `storage_path`, y con los archivos en
                    Drive eso pasó a ser el id que le puso Google: una tira de
                    caracteres donde antes se leía «cartilla-vacunas.pdf». El
                    nombre del archivo no está en la base —se queda en el Drive de
                    su dueño— y el del documento ya se lee en el campo de abajo. */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-ink font-medium truncate">{etiquetaDeTipo(draft.mime_type, tt.documentos.tipos)}</p>
                  <p className="text-xs text-muted">{formatFileSize(draft.size_bytes)}</p>
                </div>
              </div>
              {onOpenFile && (
                <button
                  type="button"
                  onClick={handleOpen}
                  disabled={opening}
                  className="w-full flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-primary-strong transition-colors hover:bg-primary-tint disabled:opacity-60"
                >
                  {opening
                    ? <><Loader2 size={15} className="animate-spin" /> {t.abriendo}</>
                    : <><ExternalLink size={15} strokeWidth={2.3} /> {t.abrir}</>
                  }
                </button>
              )}
              {openError && <p className="text-xs text-danger-strong font-semibold">{openError}</p>}
            </>
          )}
        </Field>

        <Field label={t.nombre} htmlFor="doc-name">
          <input
            id="doc-name"
            ref={firstFieldRef}
            type="text"
            value={draft.name}
            onChange={e => patch({ name: e.target.value })}
            placeholder={t.nombreEjemplo}
            required
            className="field-input"
          />
        </Field>

        {/* La misma pastilla que los filtros de la pantalla (`CategoryChip`):
            elegir «Salud» al guardar y filtrar por «Salud» son el mismo gesto
            sobre la misma cosa, y se habían quedado con dos aspectos distintos. */}
        <Field label={t.categoria} spacing="group">
          <div className="flex flex-wrap gap-2">
            {DOC_CATEGORIES.map(cat => (
              <CategoryChip
                key={cat.key}
                category={cat.key}
                label={tt.comun.categoriasDeDocumento[cat.key]}
                selected={draft.category === cat.key}
                onClick={() => patch({ category: cat.key })}
              />
            ))}
          </div>
        </Field>

        {/* Los círculos de color de toda la app y no los chips de texto que había
            aquí: de quién es algo se elige igual en Tareas, en el calendario y en
            Finanzas, y este era el único sitio donde se elegía sin color. */}
        <AssigneePicker
          value={draft}
          onChange={patch}
          members={members}
          kids={kids}
          label={t.deQuienEs}
          hint={t.opcional}
        />

        {/* Quién lo ve no es de quién es (27-12-2026). Elegir a Lucía en «De quién
            es» se leía como «solo lo ve Lucía», y no es así: la RLS de `documents`
            deja verlo a toda la familia, ficha y archivo. Se dice aquí, junto a lo
            que se confunde con ello, y no se ofrece nada que no exista. */}
        <div data-quien-lo-ve>
          <p className="text-xs font-semibold text-ink">{t.quienLoVe}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">{t.quienLoVeDetalle}</p>
        </div>

        <Field label={t.descripcion} htmlFor="doc-description" hint={t.opcional}>
          <input
            id="doc-description"
            type="text"
            value={draft.description}
            onChange={e => patch({ description: e.target.value })}
            placeholder={t.descripcionEjemplo}
            className="field-input"
          />
        </Field>

        {/* Opcional a propósito: la mayoría de documentos no caducan y obligar a
            poner fecha convertiría subir un papel en un interrogatorio. Los que
            sí caducan —DNI, seguro, ITV— son justo los que se pasan sin avisar,
            y de esta fecha tira el aviso diario. */}
        <Field label={t.caducaEl} htmlFor="doc-expires" hint={t.opcional}>
          <input
            id="doc-expires"
            type="date"
            value={draft.expires_on}
            onChange={e => patch({ expires_on: e.target.value })}
            className="field-input"
          />
        </Field>
      </form>
      )}
    </BottomSheet>
  )
}
