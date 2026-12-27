import type {
  Budget, Child, Document, Event, Expense, Family, FamilyInvite, FamilyMember,
  FixedEntry, List, ListItem, MealPlan, Note, Quote, Task,
} from '@/types'
import { getLocalDateString } from './date-utils'
import { safeFileName } from './text'
import { textosDelNavegador, type Diccionario } from './i18n'

/**
 * La copia de seguridad de una familia.
 *
 * Existe porque los papeles ya la prometían y no había mecanismo: `/privacidad`
 * dice que puedes exportar tus datos y `/terminos` recomienda dos veces
 * "conservar copias de la información importante", sin dar manera de hacerlo. Y
 * porque todo esto vive en un único proyecto Supabase del plan gratuito.
 *
 * **No hace falta servidor.** El store ya tiene en memoria todo lo de la familia
 * activa, y ya filtrado por RLS, que es exactamente lo que significa "tus datos".
 * Así que esto es lógica pura sobre lo que la pantalla ya tenía, sin ruta API, sin
 * clave de servicio y sin tabla nueva. Funciona igual en modo demo, que además es
 * lo que permite probarlo.
 *
 * El archivo es un volcado fiel de filas **con sus ids**, no un informe bonito:
 * sirve para los dos desastres de verdad —borrar algo sin querer y querer mirar
 * cómo era, o perder el proyecto entero y tener que reconstruirlo—. El camino de
 * vuelta está escrito en `docs/project-status.md`.
 */

/**
 * Sube si cambia la forma del archivo, para que un JSON viejo se reconozca.
 *
 * 2 (27-12-2026): la copia puede llevar solo algunas categorías, y dice cuáles en
 * `categorias`. Una tabla vacía en una copia de la versión 2 puede ser que no
 * había nada **o** que no se eligió: lo dice esa lista, no la tabla.
 */
export const VERSION_EXPORT = 2

/**
 * Lo que se puede dejar fuera de una copia. La familia, sus personas y las
 * invitaciones van siempre: son a quién apunta todo lo demás (`member_id`,
 * `child_id`), y una copia sin ellas no se puede volver a encajar.
 */
export const CATEGORIAS_DE_COPIA = ['calendario', 'tareas', 'listas', 'comidas', 'notas', 'finanzas', 'documentos'] as const
export type CategoriaDeCopia = (typeof CATEGORIAS_DE_COPIA)[number]

/** Los datos con las categorías que no se eligieron vaciadas. No toca el original. */
export function datosDeLasCategorias(datos: DatosParaExportar, categorias: readonly CategoriaDeCopia[]): DatosParaExportar {
  const con = new Set(categorias)
  return {
    family: datos.family,
    members: datos.members,
    invites: datos.invites,
    kids: datos.kids,
    events: con.has('calendario') ? datos.events : [],
    tasks: con.has('tareas') ? datos.tasks : [],
    lists: con.has('listas') ? datos.lists : [],
    listItems: con.has('listas') ? datos.listItems : [],
    meals: con.has('comidas') ? datos.meals : [],
    notes: con.has('notas') ? datos.notes : [],
    fixedEntries: con.has('finanzas') ? datos.fixedEntries : [],
    budgets: con.has('finanzas') ? datos.budgets : [],
    expenses: con.has('finanzas') ? datos.expenses : [],
    quotes: con.has('finanzas') ? datos.quotes : [],
    documents: con.has('documentos') ? datos.documents : [],
  }
}

/** Lo que el store tiene y va a la copia. Los nombres son los de las tablas. */
export interface DatosParaExportar {
  family: Family
  members: FamilyMember[]
  invites: FamilyInvite[]
  kids: Child[]
  events: Event[]
  tasks: Task[]
  lists: List[]
  listItems: ListItem[]
  meals: MealPlan[]
  notes: Note[]
  fixedEntries: FixedEntry[]
  budgets: Budget[]
  expenses: Expense[]
  quotes: Quote[]
  documents: Document[]
}

export interface Exportacion {
  farpi_export: number
  exportado_el: string
  familia: { id: string; nombre: string }
  /** Qué categorías se eligieron. La familia y sus personas van siempre. */
  categorias: CategoriaDeCopia[]
  aviso: string
  datos: {
    families: Family[]
    family_members: FamilyMember[]
    family_invites: FamilyInvite[]
    children: Child[]
    events: Event[]
    tasks: Task[]
    lists: List[]
    list_items: ListItem[]
    meal_plans: MealPlan[]
    notes: Note[]
    fixed_entries: FixedEntry[]
    budgets: Budget[]
    expenses: Expense[]
    quotes: Quote[]
    documents: Document[]
  }
}

/**
 * Dos cosas **no** entran, y no es un olvido:
 *
 * - `storage_connections`, que son los tokens de Google Drive. Un refresh token es
 *   una llave permanente al disco de una persona y no baja a un archivo de la
 *   carpeta de Descargas ni por accidente. El store ni los tiene, y así se queda.
 * - `push_subscriptions`: endpoints técnicos de cada navegador. No son datos de la
 *   familia y no sirven para reponer nada.
 *
 * Los **archivos** de los documentos tampoco: viven en el Google Drive de quien
 * los subió, que es un disco de verdad con su propia papelera. Lo que va es la
 * ficha, con `storage_path` y `storage_owner`, que es lo que permite volver a
 * encajarlos.
 */
export function construirExportacion(
  todos: DatosParaExportar,
  ahora: Date = new Date(),
  categorias: readonly CategoriaDeCopia[] = CATEGORIAS_DE_COPIA,
): Exportacion {
  const datos = datosDeLasCategorias(todos, categorias)
  return {
    farpi_export: VERSION_EXPORT,
    exportado_el: ahora.toISOString(),
    familia: { id: datos.family.id, nombre: datos.family.name },
    categorias: CATEGORIAS_DE_COPIA.filter(c => categorias.includes(c)),
    aviso: 'Los archivos de los documentos no están en este archivo: viven en el Google Drive de quien los subió. Aquí está su ficha, con la referencia para volver a encontrarlos.',
    datos: {
      families: [datos.family],
      family_members: datos.members,
      family_invites: datos.invites,
      children: datos.kids,
      events: datos.events,
      tasks: datos.tasks,
      lists: datos.lists,
      list_items: datos.listItems,
      meal_plans: datos.meals,
      notes: datos.notes,
      fixed_entries: datos.fixedEntries,
      budgets: datos.budgets,
      expenses: datos.expenses,
      quotes: datos.quotes,
      documents: datos.documents,
    },
  }
}

/**
 * `farpi-garcia-farpon-2026-08-27.json`.
 *
 * La fecha sale de `getLocalDateString` y no de `toISOString`, que es la regla de
 * la casa para las fechas familiares: a las 00:30 de un martes, la de UTC sería
 * lunes y la copia parecería del día anterior.
 */
export function nombreDeArchivo(nombreFamilia: string, ahora: Date = new Date(), cifrada = false): string {
  const nombre = safeFileName(nombreFamilia || 'familia')
  return `farpi-${nombre}-${getLocalDateString(ahora)}${cifrada ? '.cifrada' : ''}.json`
}

/**
 * Qué lleva dentro, para decirlo en el botón. Lo que se ve antes de pulsar es lo
 * que hace que una copia de seguridad dé confianza: "descargar una copia" no
 * dice si están los documentos.
 */
export function resumenDeExportacion(
  datos: DatosParaExportar,
  t: Diccionario['ajustes']['copia']['resumen'] = textosDelNavegador().ajustes.copia.resumen,
): string {
  const partes: string[] = []
  const cuenta = (n: number, frase: (n: number) => string) => {
    if (n > 0) partes.push(frase(n))
  }
  cuenta(datos.members.length + datos.kids.length, t.personas)
  cuenta(datos.events.length, t.eventos)
  cuenta(datos.tasks.length, t.tareas)
  cuenta(datos.listItems.length, t.articulos)
  cuenta(datos.meals.length, t.comidas)
  cuenta(datos.notes.length, t.notas)
  cuenta(datos.expenses.length, t.apuntes)
  cuenta(datos.documents.length, t.documentos)
  return partes.join(' · ')
}
