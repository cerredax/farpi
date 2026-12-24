import { EXTENSION_POR_MIME } from './constants'
import { documentos } from './i18n/es/documentos'
import type { Diccionario } from './i18n'
import type { DocMimeType } from '@/types'

/** Pone en mayúscula la primera letra. Útil para las fechas que date-fns devuelve en minúscula. */
export function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

/**
 * Deja un texto listo para comparar en una búsqueda: minúsculas y sin tildes,
 * para que "platano" encuentre "Plátano" (nadie escribe tildes al buscar).
 */
export function normalizaParaBuscar(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

/** Quita los guiones que sobran a los lados de un slug: `-ley-aplicable-` pasa a `ley-aplicable`. */
export function recortaGuiones(value: string): string {
  return value.replace(/^-+|-+$/g, '')
}

/**
 * Nombre de archivo apto para viajar: reutiliza `normalizaParaBuscar` para bajar
 * a minúsculas y quitar tildes, y solo añade lo suyo —deja pasar `._-`, cambia
 * el resto por guiones y cae en 'documento' si no queda nada—.
 *
 * Se usa en las dos puntas del viaje de un documento: al subirlo a Drive y al
 * servirlo desde Farpi, donde va en la cabecera `Content-Disposition`, que no
 * admite acentos ni comillas sin codificar.
 */
export function safeFileName(name: string): string {
  const slug = normalizaParaBuscar(name).replace(/[^a-z0-9._-]+/g, '-')
  return recortaGuiones(slug) || 'documento'
}

/**
 * El nombre con el que sale un documento de Farpi: el slug **y su extensión**.
 *
 * La extensión no se puede sacar del nombre porque ahí no está: en la base se
 * guarda el nombre del documento («DNI de Carlos»), no el del archivo, que se
 * queda en el Drive de quien lo subió. Sin ella, verlo en la pestaña funciona
 * —eso lo decide el `Content-Type`— pero «guardar como» deja un archivo pelado
 * que en el móvil no abre nada.
 *
 * Si el nombre ya la lleva —alguien que llamó al documento «DNI.pdf»— no se
 * repite. `.jpeg` cuenta como `.jpg`: son el mismo archivo con dos nombres.
 */
export function nombreDeDescarga(nombre: string, mime: string): string {
  const base = safeFileName(nombre)
  const extension = EXTENSION_POR_MIME[mime as DocMimeType]
  if (!extension) return base
  const yaLaLleva = base.endsWith(`.${extension}`) || (extension === 'jpg' && base.endsWith('.jpeg'))
  return yaLaLleva ? base : `${base}.${extension}`
}

/**
 * Cómo se llama ese tipo de archivo en una frase.
 *
 * Es lo que se enseña al editar un documento, donde antes iba el nombre del
 * archivo. Ese nombre ya no existe: vive en el Drive de quien lo subió y en la
 * base solo queda el del documento, que lo pone la familia. Decir «Documento
 * PDF · 350 KB» es lo que de verdad se sabe del archivo, y lo demás —cómo se
 * llama el papel— está en el campo de al lado.
 */
export function etiquetaDeTipo(mime: string, t: Diccionario['documentos']['tipos'] = documentos.tipos): string {
  if (mime === 'application/pdf') return t.pdf
  if (mime === 'image/jpeg') return t.jpg
  if (mime === 'image/png') return t.png
  if (mime.startsWith('image/')) return t.imagen
  return t.archivo
}

/** Tamaño de archivo legible: "820 KB", "1.4 MB". */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Una lista escrita para mandarla por WhatsApp.
 *
 * Farpi se comparte entre familias por WhatsApp —lo dice hasta el `openGraph` de
 * `layout.tsx`— pero una lista no salía de la app: la copia de seguridad de
 * Ajustes exporta la familia entera en JSON, que es otra cosa. Y la mitad de las
 * veces quien va al súper no tiene cuenta: es el abuelo, o el amigo que pasa por
 * allí.
 *
 * **Solo lo que falta**, no el catálogo: lo que se manda es el encargo, no el
 * inventario de lo que compra la casa. Sin nada pendiente devuelve cadena vacía,
 * y quien llama decide qué hacer con eso.
 *
 * El emoji de la lista va delante del título porque llega a un chat, no a una
 * interfaz: ahí es lo único que la distingue de un mensaje cualquiera.
 */
export function listaParaCompartir(
  nombre: string,
  emoji: string | null,
  pendientes: { text: string; quantity: number }[],
): string {
  if (pendientes.length === 0) return ''
  const titulo = `${emoji ?? '📋'} ${nombre}`
  const lineas = pendientes.map(item =>
    // La cantidad solo cuando pasa de una, igual que en la fila: "×1" es decir
    // lo que ya dice el renglón.
    item.quantity > 1 ? `- ${item.text} ×${item.quantity}` : `- ${item.text}`,
  )
  return [titulo, ...lineas].join('\n')
}

/**
 * Lo que falta de **todas** las listas en un solo mensaje, una detrás de otra y separadas por una línea en blanco
 * (24-12-2026). Es lo que se manda desde Listas: quien va al súper recibe la compra entera, no una lista por chat.
 * Las listas que están al día no salen, y si ninguna tiene nada pendiente no hay nada que mandar.
 */
export function listasParaCompartir(
  listas: { nombre: string; emoji: string | null; pendientes: { text: string; quantity: number }[] }[],
): string {
  return listas
    .map(l => listaParaCompartir(l.nombre, l.emoji, l.pendientes))
    .filter(texto => texto !== '')
    .join('\n\n')
}
