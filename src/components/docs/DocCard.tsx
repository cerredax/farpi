'use client'

import { format, parseISO } from 'date-fns'
import { ExternalLink, Loader2, Pencil } from 'lucide-react'
import { useAbrirDocumento } from './useAbrirDocumento'
import { FileTypeIcon } from './FileTypeIcon'
import { fondoDePersona } from '@/lib/assignees'
import { DOC_CATEGORY, FAMILY_COLOR } from '@/lib/constants'
import { docCategoryOf, selectExpiryState } from '@/lib/selectors'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { formatFileSize } from '@/lib/text'
import type { Document } from '@/types'

const CADUCIDAD_ESTILO = {
  caducado: 'bg-danger-soft text-danger-strong',
  pronto:   'bg-sand/25 text-sand-strong',
  vigente:  'bg-surface text-muted',
} as const

interface DocCardProps {
  doc: Document
  /** Nombre de la persona asignada, si la hay. Sin ella, el documento es de toda la familia. */
  assigneeName?: string
  assigneeColor?: string
  onEdit: () => void
  /** La dirección del archivo; sin ella, tocar la tarjeta abre la ficha como antes. */
  onOpenFile?: (doc: Document) => Promise<string>
}

/** Tarjeta de documento en el listado, con categoría, dueño y metadatos. */
export function DocCard({ doc, assigneeName, assigneeColor, onEdit, onOpenFile }: DocCardProps) {
  const t = useT()
  const locale = localeDeFechas(useIdioma())
  const categoria = docCategoryOf(doc)
  const etiqueta = t.comun.categoriasDeDocumento[categoria]
  const { emoji } = DOC_CATEGORY[categoria]
  const fecha = (iso: string) => format(parseISO(iso), t.documentos.tarjeta.formatoFecha, { locale })
  const caducidad = selectExpiryState(doc.expires_on)
  const { abrir, abriendo, error } = useAbrirDocumento(onOpenFile, t.documentos.sheet.noSeAbrio)

  return (
    /* **Dos acciones con nombre** (27-12-2026): la tarjeta abre el archivo y «Ficha» abre el formulario
       de la ficha. Era un solo botón que abría la ficha, y el archivo —lo que se viene a ver— quedaba un
       toque más allá. Lo que se permite y lo que no lo sigue decidiendo quien sirve el archivo: si no se
       puede abrir, el motivo sale debajo. */
    <article aria-label={doc.name} className="w-full bg-white rounded-2xl border border-line shadow-sm">
      <div className="flex items-stretch">
        <button
          type="button"
          onClick={() => (onOpenFile ? void abrir(doc) : onEdit())}
          aria-label={onOpenFile ? t.documentos.tarjeta.abrir(doc.name) : t.documentos.tarjeta.editarFicha(doc.name)}
          disabled={abriendo}
          data-abrir-documento
          className="min-w-0 flex-1 rounded-l-2xl pl-4 pr-2 py-3.5 flex items-start gap-3 text-left hover:bg-canvas active:bg-canvas transition-colors disabled:opacity-60"
        >
          {/* Icono de tipo */}
          <div className="w-10 h-10 rounded-xl bg-canvas flex items-center justify-center flex-shrink-0 mt-0.5">
            <FileTypeIcon mime={doc.mime_type} size={20} />
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            {/* Hasta dos líneas (27-12-2026): «Póliza del seguro del coche 2026» se quedaba en «Póliza del seguro d…», y
                el nombre es lo único que distingue dos papeles de la misma carpeta. */}
            <p translate="no" className="font-bold text-ink text-sm leading-snug line-clamp-2 wrap-anywhere">{doc.name}</p>
            {doc.description && (
              <p translate="no" className="text-xs text-muted mt-0.5 truncate">{doc.description}</p>
            )}
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              {/* Lo que caduca se dice aquí y no en un rincón: un papel caducado no
                  avisa por su cuenta, vale hasta que un día no vale. **Va la primera** (27-12-2026): es lo único
                  de la fila que pide hacer algo, y detrás del tamaño del archivo era lo último que se leía. */}
              {caducidad && doc.expires_on && (
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${CADUCIDAD_ESTILO[caducidad]}`}>
                  {caducidad === 'caducado'
                    ? t.documentos.tarjeta.caducoEl(fecha(doc.expires_on))
                    : t.documentos.tarjeta.caducaEl(fecha(doc.expires_on))}
                </span>
              )}
              {/* La categoría, solo su icono y sin la palabra (09-09-2026). Era una
                  píldora gris con el nombre escrito al lado, y en una fila donde ya
                  compiten la caducidad, el tamaño y la fecha se llevaba el ancho
                  para repetir la palabra por la que muchas veces se ha filtrado
                  justo arriba.
                  Y el icono es el emoji del catálogo, no un trazo de `lucide`: es lo
                  mismo que hacen la tarjeta de una nota, la de una lista y la fila
                  de un gasto, y ser la única sección con otro idioma de iconos no
                  venía de ninguna decisión de producto.
                  El nombre sigue estando para quien no ve el icono —lector de
                  pantalla— y al pasar el ratón. */}
              <span
                role="img"
                aria-label={etiqueta}
                title={etiqueta}
                className="flex-shrink-0 text-base leading-none"
              >
                {emoji}
              </span>
              {/* De quién es, con la etiqueta de toda la app: el color de la persona
                  de fondo y el nombre en tinta. Iba en color macizo con el texto
                  calculado encima, que es lo que hacían todas antes de que la
                  paleta de hijos se aclarara a L* 71-88; en esos tonos el blanco no
                  llega al contraste. */}
              {assigneeName && (
                <span
                  className="etiqueta-persona max-w-[7rem] px-1.5 py-0.5 text-[11px]"
                  style={{ backgroundColor: fondoDePersona(assigneeColor ?? FAMILY_COLOR) }}
                >
                  {assigneeName}
                </span>
              )}
              <span className="text-xs text-muted tabular-nums">
                {formatFileSize(doc.size_bytes)} · {fecha(doc.created_at)}
              </span>
            </div>
          </div>

          {/* Que se abre en otra pestaña. */}
          {onOpenFile && (abriendo
            ? <Loader2 size={16} strokeWidth={2.4} className="mt-2.5 flex-shrink-0 animate-spin text-muted" aria-hidden />
            : <ExternalLink size={16} strokeWidth={2.4} className="mt-2.5 flex-shrink-0 text-primary-strong" aria-hidden />)}
        </button>
        {onOpenFile && (
          <button
            type="button"
            onClick={onEdit}
            aria-label={t.documentos.tarjeta.editarFicha(doc.name)}
            className="flex w-14 flex-shrink-0 flex-col items-center justify-center gap-0.5 rounded-r-2xl border-l border-hairline text-[11px] font-semibold text-muted transition-colors hover:bg-canvas hover:text-ink"
          >
            <Pencil size={15} strokeWidth={2.3} aria-hidden />
            {t.documentos.tarjeta.ficha}
          </button>
        )}
      </div>
      {error && <p role="alert" className="border-t border-hairline px-4 py-2 text-xs font-semibold text-danger-strong">{error}</p>}
    </article>
  )
}
