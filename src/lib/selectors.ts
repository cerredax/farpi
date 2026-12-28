import { extractDate, getLocalDateString, parseLocalDate } from './date-utils'
import { eventCoversDay, isAbsence, isBirthday, isDigestPlan } from './events'
import { DIAS_AVISO_CADUCIDAD, DIAS_VALIDEZ_INVITACION, DOC_CATEGORIES, MEAL_SLOTS, TASK_PRIORITIES } from './constants'
import { assigneeKeyOf } from './assignees'
import { normalizaParaBuscar } from './text'
import { textosDelNavegador, type Diccionario } from './i18n'
import type { DocCategory, Document, Event, MealPlan, MealSlot, Note, Task, TaskPriority, ListItem, List, PendingItem, ItemMatch } from '@/types'

const TASK_PRIORITY_WEIGHT = Object.fromEntries(
  TASK_PRIORITIES.map((priority, index) => [priority.value, index])
) as Record<TaskPriority, number>

const MEAL_SLOT_WEIGHT = Object.fromEntries(
  MEAL_SLOTS.map(slot => [slot.key, slot.order])
) as Record<MealSlot, number>

export function selectTodayMeals(meals: MealPlan[], today = getLocalDateString()): MealPlan[] {
  return meals.filter(m => m.date === today)
}

export function selectPendingTasks(tasks: Task[]): Task[] {
  return tasks.filter(t => !t.completed)
}

export function selectTaskGroups(tasks: Task[], today = getLocalDateString()): { pending: Task[]; completed: Task[] } {
  const pending: Task[] = []
  const completed: Task[] = []

  for (const task of tasks) {
    if (task.completed) completed.push(task)
    else pending.push(task)
  }

  pending.sort((a, b) => {
    const aOverdue = a.due_date ? a.due_date < today : false
    const bOverdue = b.due_date ? b.due_date < today : false
    if (aOverdue !== bOverdue) return aOverdue ? -1 : 1
    if (!a.due_date && !b.due_date) return TASK_PRIORITY_WEIGHT[a.priority] - TASK_PRIORITY_WEIGHT[b.priority]
    if (!a.due_date) return 1
    if (!b.due_date) return -1
    const dateCompare = a.due_date.localeCompare(b.due_date)
    return dateCompare !== 0 ? dateCompare : TASK_PRIORITY_WEIGHT[a.priority] - TASK_PRIORITY_WEIGHT[b.priority]
  })

  completed.sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))

  return { pending, completed }
}

/**
 * Parte las tareas pendientes en las que reclaman hoy y el resto. Lo vencido cuenta
 * como de hoy; sin fecha va al resto.
 */
export function selectTodayTasks(
  tasks: Task[],
  today = getLocalDateString(),
): { hoy: Task[]; resto: Task[] } {
  const hoy: Task[] = []
  const resto: Task[] = []

  for (const task of tasks) {
    if (task.due_date && task.due_date <= today) hoy.push(task)
    else resto.push(task)
  }

  return { hoy, resto }
}

export function selectPendingItems(listItems: ListItem[], lists: List[]): PendingItem[] {
  const listsById = new Map(lists.map(list => [list.id, list]))

  return listItems
    .filter(i => !i.completed)
    .map(i => {
      const list = listsById.get(i.list_id)
      return { ...i, list_name: list?.name ?? '', list_emoji: list?.emoji ?? null }
    })
}

/**
 * Qué cestas tienen algo pendiente, con su icono y **con lo suyo dentro**: cada ítem
 * va en su cesta, no en una lista corrida. Sin cuenta (pegada al nombre se leía como
 * parte de él). Alfabético, para que no baile al marcar algo; dentro, el orden de la
 * lista.
 */
export function selectPendingItemsByList(
  items: PendingItem[],
): { id: string; name: string; emoji: string | null; items: PendingItem[] }[] {
  const porLista = new Map<string, { id: string; name: string; emoji: string | null; items: PendingItem[] }>()

  for (const item of items) {
    const cesta = porLista.get(item.list_id)
    if (cesta) cesta.items.push(item)
    else porLista.set(item.list_id, { id: item.list_id, name: item.list_name, emoji: item.list_emoji, items: [item] })
  }

  return [...porLista.values()].sort((a, b) => compararTexto(a.name, b.name))
}

/** Las listas para su pantalla: primero las que tienen algo pendiente y, dentro de cada grupo, alfabético. */
export function selectSortedLists(lists: List[], items: ListItem[]): List[] {
  const conPendientes = new Set(items.filter(i => !i.completed).map(i => i.list_id))

  return [...lists].sort((a, b) => {
    const aPend = conPendientes.has(a.id)
    const bPend = conPendientes.has(b.id)
    if (aPend !== bPend) return aPend ? -1 : 1
    return compararTexto(a.name, b.name)
  })
}

/** Cómo llama una casa a la lista de la compra, ya en minúsculas y sin tildes (`normalizaParaBuscar`). */
const NOMBRES_DE_LA_COMPRA = ['compra', 'lista de la compra', 'shopping', 'shopping list']

/**
 * La lista de la compra, **por su nombre**: es a la que va «Dictar compra» en Inicio (14-12-2026), que solo se ofrece
 * cuando existe. Es otra cosa que `selectCestaDestino`, la del `+`, que se elige por lo que tiene pendiente.
 * `undefined` si ninguna se llama así.
 */
export function selectListaDeLaCompra(lists: List[]): List | undefined {
  return lists.find(lista => NOMBRES_DE_LA_COMPRA.includes(normalizaParaBuscar(lista.name.trim())))
}

/**
 * A qué cesta va lo que se apunte desde Inicio.
 *
 * La que más cosas tiene pendientes, que en una casa es la de la compra prácticamente siempre; si no falta nada en
 * ninguna, o empatan, la primera. **Se elige una y se dice cuál** —el sheet se titula «Añadir a Compra»— en vez de
 * ofrecer un selector de listas: apuntar desde aquí existe para que «se ha acabado el café» cueste dos toques, y un
 * desplegable delante lo devuelve a cuatro. Para elegir cesta ya está la pantalla de listas, a un toque de Inicio.
 *
 * `null` sin ninguna lista creada: entonces no hay botón.
 */
export function selectCestaDestino(lists: List[], pendientes: Pick<ListItem, 'list_id'>[]): List | null {
  if (lists.length === 0) return null
  const pendientesPorLista = new Map<string, number>()
  for (const item of pendientes) {
    pendientesPorLista.set(item.list_id, (pendientesPorLista.get(item.list_id) ?? 0) + 1)
  }
  return lists.reduce(
    (mejor, lista) =>
      (pendientesPorLista.get(lista.id) ?? 0) > (pendientesPorLista.get(mejor.id) ?? 0) ? lista : mejor,
    lists[0],
  )
}

/**
 * Qué frase de calma lleva la agenda de hoy en Inicio, si lleva alguna.
 *
 * Solo cuando el día está vacío **de verdad**: si hay planes, tareas para hoy o un cumpleaños, la tarjeta ya tiene algo
 * que enseñar y no lleva ninguna (`null`).
 *
 * Son dos porque no es lo mismo un día vacío con la casa al día (`'total'`) que uno sin nada a una hora **pero con cosas
 * pendientes** debajo (`'sinAgenda'`). La segunda decía «Hoy no hay nada señalado. Lo demás puede esperar.» y se cambió
 * el 05-09-2026: salía justo cuando sí quedaba algo —tareas sin fecha, la compra— y encima pegada a los bloques que las
 * enseñan, así que la app decidía por la casa que eso podía esperar. Ahora dice lo que pasa y se calla el resto, que
 * está debajo con sus propios títulos.
 */
export function selectCalmaDelDia(dia: {
  planesHoy: number
  tareasHoy: number
  cumplesHoy: number
  tareasPendientes: number
  itemsPendientes: number
}): 'total' | 'sinAgenda' | null {
  if (dia.planesHoy > 0 || dia.tareasHoy > 0 || dia.cumplesHoy > 0) return null
  return dia.tareasPendientes === 0 && dia.itemsPendientes === 0 ? 'total' : 'sinAgenda'
}

/** Orden alfabético en español: ignora tildes y mayúsculas, y la ñ va tras la n. */
function compararTexto(a: string, b: string): number {
  return a.localeCompare(b, 'es', { sensitivity: 'base' })
}

/** Los ítems de una lista, partidos en pendientes y hechos, cada grupo en orden alfabético. */
export function selectListItemGroups(items: ListItem[]): { pending: ListItem[]; completed: ListItem[] } {
  const pending: ListItem[] = []
  const completed: ListItem[] = []

  for (const item of items) {
    if (item.completed) completed.push(item)
    else pending.push(item)
  }

  pending.sort((a, b) => compararTexto(a.text, b.text))
  completed.sort((a, b) => compararTexto(a.text, b.text))

  return { pending, completed }
}

/**
 * Busca un texto en los ítems de todas las listas («¿en qué lista apunté esto?»). Los
 * pendientes van antes que los hechos; dentro de cada grupo, el orden de la lista.
 */
export function selectItemMatches(listItems: ListItem[], lists: List[], query: string): ItemMatch[] {
  const consulta = normalizaParaBuscar(query.trim())
  if (!consulta) return []

  const listsById = new Map(lists.map(list => [list.id, list]))

  return listItems
    .filter(item => normalizaParaBuscar(item.text).includes(consulta))
    .map(item => {
      const list = listsById.get(item.list_id)
      return { ...item, list_name: list?.name ?? '', list_emoji: list?.emoji ?? null }
    })
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1
      const porLista = compararTexto(a.list_name, b.list_name)
      return porLista !== 0 ? porLista : compararTexto(a.text, b.text)
    })
}

/**
 * Sugerencias sacadas de lo que la familia ya ha escrito (platos o ítems): el
 * catálogo se alimenta solo del historial. Sin consulta devuelve lo más repetido;
 * con consulta, lo que coincide. Se agrupa sin tildes ni mayúsculas y se muestra la
 * forma escrita más veces.
 */
export function selectSuggestions(values: string[], query: string, limit = 5): string[] {
  const consulta = normalizaParaBuscar(query.trim())

  const porClave = new Map<string, { texto: string; veces: number; formas: Map<string, number> }>()

  for (const value of values) {
    const texto = value.trim()
    if (!texto) continue
    const clave = normalizaParaBuscar(texto)
    if (consulta && !clave.includes(consulta)) continue

    const entrada = porClave.get(clave) ?? { texto, veces: 0, formas: new Map<string, number>() }
    entrada.veces += 1
    const formaVeces = (entrada.formas.get(texto) ?? 0) + 1
    entrada.formas.set(texto, formaVeces)
    // Gana la grafía más usada; a empate, la primera que se vio.
    if (formaVeces > (entrada.formas.get(entrada.texto) ?? 0)) entrada.texto = texto
    porClave.set(clave, entrada)
  }

  // Lo ya escrito entero no se sugiere: no aporta nada teclear lo mismo.
  if (consulta) porClave.delete(consulta)

  return [...porClave.values()]
    .sort((a, b) => (b.veces !== a.veces ? b.veces - a.veces : a.texto.localeCompare(b.texto)))
    .slice(0, limit)
    .map(entrada => entrada.texto)
}

/**
 * Las dos maneras de mirar las listas (27-12-2026): **por lista** (las tarjetas, y dentro de cada una lo suyo) y
 * **lo que falta** (lo pendiente de todas, de una vez). La elegida va en la URL (`/lists?vista=falta`) para que
 * aguante una recarga y para que «Ver todo lo que falta» de Inicio pueda abrirla; sin parámetro, o con otro, es
 * «por lista», que es lo que abre la barra de navegación.
 */
export type VistaDeListas = 'listas' | 'falta'
export const PARAMETRO_VISTA_DE_LISTAS = 'vista'

export function vistaDeListas(param: string | null | undefined): VistaDeListas {
  return param === 'falta' ? 'falta' : 'listas'
}

/**
 * **Todo lo que falta en casa, agrupado por lista** (27-12-2026): lo pendiente de todas las listas, sin «Lo de
 * siempre», para consultarlo y marcarlo sin abrir una a una. Las listas por orden alfabético (con el `id` para
 * desempatar dos que se llamen igual, que son dos grupos y no uno) y, dentro, lo suyo también. **Una lista sin nada
 * pendiente no sale**: es lo que hace que un grupo desaparezca al marcar su última cosa.
 *
 * `consulta` filtra **solo lo pendiente**, sin tildes ni mayúsculas: buscar en esta vista es buscar en lo que falta.
 * Un ítem cuya lista no está (no debería pasar: las dos vienen de la misma familia) no se enseña.
 */
export function selectLoQueFalta(lists: List[], items: ListItem[], consulta = ''): { list: List; items: ListItem[] }[] {
  const buscada = normalizaParaBuscar(consulta.trim())
  const porLista = new Map<string, ListItem[]>()
  for (const item of items) {
    if (item.completed) continue
    if (buscada && !normalizaParaBuscar(item.text).includes(buscada)) continue
    const suyos = porLista.get(item.list_id)
    if (suyos) suyos.push(item)
    else porLista.set(item.list_id, [item])
  }
  return lists
    .filter(list => porLista.has(list.id))
    .sort((a, b) => compararTexto(a.name, b.name) || a.id.localeCompare(b.id))
    .map(list => ({ list, items: porLista.get(list.id)!.sort((a, b) => compararTexto(a.text, b.text)) }))
}

/** Lo que falta en cada lista, alfabético, para adelantarlo en su tarjeta (importa qué falta, no el % hecho). */
export function selectPendingTextsByList(items: ListItem[]): Map<string, string[]> {
  const porLista = new Map<string, string[]>()

  for (const item of items) {
    if (item.completed) continue
    const textos = porLista.get(item.list_id)
    if (textos) textos.push(item.text)
    else porLista.set(item.list_id, [item.text])
  }

  for (const textos of porLista.values()) textos.sort(compararTexto)

  return porLista
}

/**
 * Las **ausencias** —vacaciones y descansos— que asoman en el tramo que se está
 * mirando, por fecha de inicio. Alimentan el bloque "Vacaciones y descansos" del
 * calendario, que dice de quién son y hasta cuándo. Solapan si empiezan antes de que
 * acabe el tramo y acaban después de que empiece.
 */
export function selectVisibleAbsences(events: Event[], desde: string, hasta: string): Event[] {
  return events
    .filter(isAbsence)
    .filter(v => {
      const inicio = extractDate(v.start_at)
      const fin = v.end_at ? extractDate(v.end_at) : inicio
      return inicio <= hasta && fin >= desde
    })
    .sort((a, b) => extractDate(a.start_at).localeCompare(extractDate(b.start_at)))
}

/**
 * Los cumpleaños apuntados que caen en el tramo que se está mirando, por fecha.
 * Alimentan el bloque "Cumpleaños" del calendario, **el único sitio del calendario
 * donde salen**. Un cumpleaños dura un día: no hay solape que mirar.
 */
export function selectVisibleBirthdays(events: Event[], desde: string, hasta: string): Event[] {
  return events
    .filter(isBirthday)
    .filter(e => {
      const fecha = extractDate(e.start_at)
      return fecha >= desde && fecha <= hasta
    })
    .sort((a, b) => extractDate(a.start_at).localeCompare(extractDate(b.start_at)))
}

export function selectSortedMeals(meals: MealPlan[]): MealPlan[] {
  return [...meals].sort((a, b) => MEAL_SLOT_WEIGHT[a.slot] - MEAL_SLOT_WEIGHT[b.slot])
}

export function selectMealsByCell(meals: MealPlan[]): Map<string, MealPlan> {
  return new Map(meals.map(meal => [`${meal.date}:${meal.slot}`, meal]))
}

export function selectOccupiedMealSlots(meals: MealPlan[], date?: string): MealSlot[] {
  if (!date) return []
  return meals.filter(meal => meal.date === date).map(meal => meal.slot)
}

export function selectTodayEvents(events: Event[]): Event[] {
  const today = new Date()
  // Solo planes: vacaciones, descansos y festivos durarían días y saldrían aquí
  // todas las mañanas.
  return events.filter(e => isDigestPlan(e) && eventCoversDay(e, today))
}

/** Qué le pasa a un documento con su fecha de caducidad. `null` = no caduca. */
export type EstadoCaducidad = 'caducado' | 'pronto' | 'vigente'

/**
 * Convierte la fecha de caducidad guardada en algo que se ve venir; la comparten la
 * tarjeta del documento y el recordatorio diario.
 */
export function selectExpiryState(
  expiresOn: string | null,
  today = getLocalDateString(),
): EstadoCaducidad | null {
  if (!expiresOn) return null
  if (expiresOn < today) return 'caducado'
  // Al mediodía, así que un cambio de hora no convierte 30 días en 29.
  const dias = Math.round(
    (parseLocalDate(expiresOn).getTime() - parseLocalDate(today).getTime()) / 86_400_000
  )
  return dias <= DIAS_AVISO_CADUCIDAD ? 'pronto' : 'vigente'
}

/** Los papeles que piden algo: los que ya vencieron y los que están a punto. */
export interface DocsQueCaducan {
  /** Ya vencidos, del más viejo al más reciente: el que más tiempo lleva mal. */
  caducados: Document[]
  /** Dentro de `DIAS_AVISO_CADUCIDAD`, del más cercano al más lejano. */
  pronto: Document[]
}

/**
 * Qué papeles hay que renovar, para el aviso de Inicio. Se devuelven en dos grupos
 * porque el aviso los cuenta por separado ("2 han caducado y 1 caduca pronto") y lo
 * vencido manda.
 */
export function selectExpiringDocs(
  documents: Document[],
  today = getLocalDateString(),
): DocsQueCaducan {
  const caducados: Document[] = []
  const pronto: Document[] = []

  for (const doc of documents) {
    const estado = selectExpiryState(doc.expires_on, today)
    if (estado === 'caducado') caducados.push(doc)
    else if (estado === 'pronto') pronto.push(doc)
  }

  const porFecha = (a: Document, b: Document) => (a.expires_on ?? '').localeCompare(b.expires_on ?? '')
  caducados.sort(porFecha)
  pronto.sort(porFecha)

  return { caducados, pronto }
}

/**
 * Si una invitación que sigue en «pendiente» ya no sirve para entrar. La decisión la
 * toma `accept_family_invite` en la base; esto solo evita que Ajustes mienta.
 * `created_at` es un `timestamptz`: se compara por el día y no por el instante.
 */
export function invitacionCaducada(
  createdAt: string | null | undefined,
  today = getLocalDateString(),
): boolean {
  // Sin fecha legible se dice que **no** ha caducado: es la única respuesta honesta
  // cuando no se sabe, y evita reventar con filas de un mock viejo sin `created_at`.
  if (!createdAt) return false
  const desde = parseLocalDate(createdAt.slice(0, 10))
  if (Number.isNaN(desde.getTime())) return false

  const dias = Math.round((parseLocalDate(today).getTime() - desde.getTime()) / 86_400_000)
  return dias > DIAS_VALIDEZ_INVITACION
}

/** Las tareas de una persona (su clave de `assigneeKeyOf`), o todas si no se pide ninguna. */
export function selectTasksOf(tasks: Task[], key: string | null): Task[] {
  return key ? tasks.filter(t => assigneeKeyOf(t) === key) : tasks
}

/** Busca texto libre en las tareas: título y notas. */
export function selectTaskMatches(tasks: Task[], query: string): Task[] {
  const consulta = normalizaParaBuscar(query.trim())
  if (!consulta) return tasks
  return tasks.filter(t =>
    normalizaParaBuscar(`${t.title} ${t.notes ?? ''}`).includes(consulta)
  )
}

/** Busca texto libre en los documentos: nombre y descripción. */
export function selectDocumentMatches(documents: Document[], query: string): Document[] {
  const consulta = normalizaParaBuscar(query.trim())
  if (!consulta) return documents
  return documents.filter(d =>
    normalizaParaBuscar(`${d.name} ${d.description ?? ''}`).includes(consulta)
  )
}

/** La categoría con la que cuenta un documento: sin categoría es «Otros», como en su tarjeta. */
export function docCategoryOf(doc: Document): DocCategory {
  return doc.category ?? 'otros'
}

/**
 * Qué categorías se ofrecen como filtro en Documentos: **solo las que tienen algún
 * papel dentro**, en el orden del catálogo. Una categoría vacía es un filtro muerto
 * y las once eran un muro (cuatro filas a 390 px).
 *
 * `activa` se mantiene aunque se quede sin documentos: si se borra el último
 * mientras se mira, la pastilla no puede desaparecer bajo el dedo.
 */
export function selectDocCategoryFilters(
  documents: Document[],
  activa: DocCategory | null = null,
): { key: DocCategory; label: string }[] {
  const conAlgo = new Set(documents.map(docCategoryOf))
  if (activa) conAlgo.add(activa)
  return DOC_CATEGORIES.filter(c => conAlgo.has(c.key))
}

/**
 * Los documentos que se ven en la pantalla: los de la categoría puesta y, de esos,
 * los que casan con lo buscado. **La categoría acota y la búsqueda busca dentro de lo
 * acotado**: buscar «seguro» con Personal puesto no saca los papeles de Seguros.
 */
export function selectVisibleDocuments(
  documents: Document[],
  category: DocCategory | null,
  query: string,
): Document[] {
  const deLaCategoria = category
    ? documents.filter(d => docCategoryOf(d) === category)
    : documents
  return selectDocumentMatches(deLaCategoria, query)
}

/**
 * Las notas en el orden en que se leen: las fijadas primero y, dentro de cada grupo,
 * lo tocado hace menos. Mismo orden que el índice de la tabla, para que pantalla y
 * base no discrepen.
 */
export function selectSortedNotes(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    return b.updated_at.localeCompare(a.updated_at)
  })
}

/** Busca texto libre en las notas: título y cuerpo (es lo único que las encuentra con el tiempo). */
export function selectNoteMatches(notes: Note[], query: string): Note[] {
  const consulta = normalizaParaBuscar(query.trim())
  if (!consulta) return notes
  return notes.filter(n =>
    normalizaParaBuscar(`${n.title} ${n.body ?? ''}`).includes(consulta)
  )
}

/**
 * Busca texto libre en los eventos: título y descripción, en todo el calendario y no
 * solo en el tramo que se ve (el pasado no se pinta).
 */
export function selectEventMatches(events: Event[], query: string): Event[] {
  const consulta = normalizaParaBuscar(query.trim())
  if (!consulta) return []
  return events
    .filter(e => normalizaParaBuscar(`${e.title} ${e.description ?? ''}`).includes(consulta))
    .sort((a, b) => a.start_at.localeCompare(b.start_at))
}

/**
 * Las tareas que se pintan en un día del calendario: las que vencen ese día y, en hoy,
 * también las atrasadas (lo atrasado se arrastra a hoy). Fechas en yyyy-MM-dd.
 */
export function selectTareasDelDia(tasks: Task[], dia: string, hoy: string): Task[] {
  return tasks.filter(t => t.due_date && (t.due_date < hoy ? dia === hoy : t.due_date === dia))
}

/** Un resultado del buscador de la agenda: un plan, una ausencia o una tarea, con la fecha por la que se ordena. */
export type CoincidenciaDeAgenda =
  | { tipo: 'plan'; fecha: string; event: Event }
  | { tipo: 'ausencia'; fecha: string; event: Event }
  | { tipo: 'tarea'; fecha: string; task: Task }

/** A igual fecha: planes, luego ausencias, luego tareas. */
const ORDEN_DE_TIPOS: Record<CoincidenciaDeAgenda['tipo'], number> = { plan: 0, ausencia: 1, tarea: 2 }

/**
 * Lo que encuentra el buscador del calendario: **los planes y las tareas pendientes con
 * fecha** (27-12-2026), juntos y por fecha. Buscando «seguro» salía la cita del seguro y
 * no «Renovar el seguro del coche», que vence el mismo mes y está en el mismo calendario:
 * la agenda pinta las tareas en su día, y el buscador era lo único que no las veía. Las
 * hechas y las sin fecha no: el calendario tampoco las pinta. A igual día, el plan
 * primero, como en la fila del día.
 */
export function selectAgendaMatches(
  events: Event[],
  tasks: Task[],
  query: string,
  /**
   * El nombre de quien falta en una ausencia (27-12-2026): «Carlos» encuentra sus vacaciones, que se titulan
   * «Vacaciones» y no llevan su nombre en ningún campo. Las ausencias salen **una vez cada una**, como
   * `ausencia` y no como plan, igual que en el bloque «Vacaciones y descansos» de la agenda.
   */
  nombreDe: (event: Event) => string | null | undefined = () => null,
): CoincidenciaDeAgenda[] {
  const consulta = normalizaParaBuscar(query.trim())
  if (!consulta) return []
  const planes: CoincidenciaDeAgenda[] = selectEventMatches(events.filter(e => !isAbsence(e)), query)
    .map(event => ({ tipo: 'plan', fecha: event.start_at.slice(0, 10), event }))
  const ausencias: CoincidenciaDeAgenda[] = events
    .filter(e => isAbsence(e) && normalizaParaBuscar(`${e.title} ${e.description ?? ''} ${nombreDe(e) ?? ''}`).includes(consulta))
    .map(event => ({ tipo: 'ausencia', fecha: event.start_at.slice(0, 10), event }))
  const tareas: CoincidenciaDeAgenda[] = selectTaskMatches(tasks.filter(t => !t.completed && !!t.due_date), query)
    .map(task => ({ tipo: 'tarea', fecha: task.due_date!, task }))
  return [...planes, ...ausencias, ...tareas].sort((a, b) =>
    a.fecha.localeCompare(b.fecha) || ORDEN_DE_TIPOS[a.tipo] - ORDEN_DE_TIPOS[b.tipo])
}

/**
 * Qué hay dentro de una familia, dicho en palabras: "3 personas, 12 eventos y 2
 * documentos", para el aviso de cerrarla. Devuelve `null` si no hay nada.
 */
export function selectFamilySummary(counts: {
  personas: number
  eventos: number
  tareas: number
  listas: number
  comidas: number
  documentos: number
}, t: Diccionario['ajustes']['familia']['resumen'] = textosDelNavegador().ajustes.familia.resumen): string | null {
  const partes: [number, (n: number) => string][] = [
    [counts.personas,   t.personas],
    [counts.eventos,    t.eventos],
    [counts.tareas,     t.tareas],
    [counts.listas,     t.listas],
    [counts.comidas,    t.comidas],
    [counts.documentos, t.documentos],
  ]

  const textos = partes
    .filter(([n]) => n > 0)
    .map(([n, frase]) => frase(n))

  if (textos.length === 0) return null
  if (textos.length === 1) return textos[0]
  return `${textos.slice(0, -1).join(', ')} ${t.y} ${textos[textos.length - 1]}`
}
