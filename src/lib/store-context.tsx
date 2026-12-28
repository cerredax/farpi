'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as store from './store'
import { mockRepos } from './mock-repos'
import { supabaseRepos } from './supabase-repos'
import { IS_DEMO_MODE } from './supabase/client'
import { debeCerrarseElMesPasado } from './budgets'
import { mensajeDeError } from './errores'
import { crearCoordinador } from './sincronizacion'
import { crearRestauraciones } from './restauraciones'
import { porcionesDeLaPantalla } from './refresco'
import { CargandoFarpi, ErrorDeArranque } from '@/components/layout/CargandoFarpi'
import { useT } from './i18n/contexto'
import { textosDelNavegador } from './i18n'
import { localeDeFechas } from './i18n/fechas'
import { idiomaDelNavegador } from './i18n/idiomas'
import { queHizoMarcar, textoAlMarcar, type ResultadoDeMarcar } from './marcar-tarea'
import { getLocalDateString } from './date-utils'
import { isYearlySeries } from './recurrence'
import { selectPendingItems, selectPendingTasks, selectTodayMeals } from './selectors'
import { filterMealsBySlots, normalizeMealSlots } from './meal-slots'
import type { LugarDelTiempo } from './tiempo'
import type { Repos } from './repos/types'
import type {
  Budget,
  BudgetDraft,
  Child,
  ChildDraft,
  Document,
  DocumentDraft,
  Event,
  EventDraft,
  Expense,
  ExpenseDraft,
  FixedEntry,
  FixedEntryDraft,
  FixedEntryOverride,
  FixedOverrideDraft,
  Family,
  FamilyInvite,
  FamilyMember,
  List,
  ListDraft,
  ListItem,
  ListItemDraft,
  MonthPlan,
  MealDraft,
  MealPlan,
  MealSlot,
  Note,
  NoteDraft,
  PendingItem,
  Quote,
  QuoteDraft,
  QuoteStatus,
  StorageConnection,
  Task,
  TaskDraft,
} from '@/types'

if (typeof window !== 'undefined' && IS_DEMO_MODE) {
  store.loadFromStorage()
}

interface StoreValue {
  isLoading: boolean
  /** Hay una operación de escritura en curso. La UI lo usa para avisar. */
  isSaving: boolean
  error: string | null
  avisoSincronizacion: string | null
  /** Descarta el error mostrado, al cerrarlo el usuario o al reintentar. */
  clearError: () => void
  /** Qué acaba de pasar, si se puede deshacer; `null` si nada. */
  undoLabel: string | null
  undo: () => Promise<void>
  clearUndo: () => void
  reload: () => Promise<void>
  activeFamilyId: string
  families: Family[]
  switchFamily: (id: string) => void
  createFamily: (name: string) => Promise<boolean>
  /** Cierra la familia activa y salta a otra. Falla si es la única. */
  deleteFamily: () => Promise<boolean>
  family: Family
  members: FamilyMember[]
  /**
   * Tu propia fila entre los miembros, para el menú de cuenta. `null` mientras
   * carga, sin sesión o si aún no figuras en esta familia.
   */
  currentMember: FamilyMember | null
  invites: FamilyInvite[]
  kids: Child[]
  allEvents: Event[]
  tasks: Task[]
  lists: List[]
  allListItems: ListItem[]
  meals: MealPlan[]
  notes: Note[]
  fixedEntries: FixedEntry[]
  /** Los meses en que un fijo valió otra cosa: solo hay fila donde se salió de lo normal. */
  fixedOverrides: FixedEntryOverride[]
  budgets: Budget[]
  expenses: Expense[]
  quotes: Quote[]
  /** Los meses ya cerrados, con su plantilla. Solo lectura: los escribe el cierre automático. */
  monthPlans: MonthPlan[]
  /**
   * Cerrar el mes a mano antes de tiempo, y deshacerlo. Reabrir **solo vale para el
   * mes en curso**; un mes pasado solo se puede dejar a cero (`emptyMonth`).
   */
  closeMonthNow: (month: string) => Promise<boolean>
  reopenMonth: (month: string) => Promise<boolean>
  emptyMonth: (month: string) => Promise<boolean>
  documents: Document[]
  /** Franjas de comida que la familia ve, normalizadas. Nunca está vacío. */
  mealSlots: MealSlot[]
  /** Las de hoy, ya sin las franjas ocultas. */
  todayMeals: MealPlan[]
  /** Fecha local que comparten la cabecera y los datos del día. */
  hoy: string
  pendingTasks: Task[]
  pendingItems: PendingItem[]
  updateFamilyName: (name: string) => Promise<boolean>
  updateMealSlots: (slots: MealSlot[]) => Promise<boolean>
  /** La ciudad del tiempo de la familia, o `null` para quitarla. Solo un admin. */
  updateWeatherPlace: (lugar: LugarDelTiempo | null) => Promise<boolean>
  inviteMember: (email: string) => Promise<boolean>
  updateMember: (id: string, name: string, color: string | null) => Promise<boolean>
  updateMemberRole: (id: string, role: 'admin' | 'member') => Promise<boolean>
  removeMember: (id: string) => Promise<boolean>
  cancelInvite: (id: string) => Promise<boolean>
  createKid: (draft: ChildDraft) => Promise<boolean>
  updateKid: (id: string, draft: ChildDraft) => Promise<boolean>
  deleteKid: (id: string) => Promise<boolean>
  createEvent: (draft: EventDraft) => Promise<Event | null>
  createEventSeries: (draft: EventDraft, weekdays: number[], endDate: string, everyWeeks?: number) => Promise<Event[]>
  createYearlySeries: (draft: EventDraft, endYear: number) => Promise<Event[]>
  updateEvent: (id: string, draft: EventDraft) => Promise<boolean>
  deleteEvent: (id: string) => Promise<boolean>
  deleteEventSeries: (groupId: string) => Promise<boolean>
  /** `true` si se guardó. El sheet de tareas se cierra solo entonces (ver `TaskSheet`). */
  createTask: (draft: TaskDraft) => Promise<boolean>
  updateTask: (id: string, draft: TaskDraft) => Promise<boolean>
  deleteTask: (id: string) => Promise<boolean>
  toggleTask: (id: string) => Promise<boolean>
  createList: (draft: ListDraft) => Promise<boolean>
  updateList: (id: string, draft: ListDraft) => Promise<boolean>
  deleteList: (id: string) => Promise<boolean>
  createListItem: (listId: string, draft: ListItemDraft) => Promise<boolean>
  updateListItem: (id: string, draft: ListItemDraft) => Promise<boolean>
  deleteListItem: (id: string) => Promise<boolean>
  toggleListItem: (id: string) => Promise<boolean>
  reabrirItemDeLista: (id: string, listaId: string) => Promise<boolean>
  setListItemQuantity: (id: string, quantity: number) => Promise<boolean>
  createMeal: (draft: MealDraft) => Promise<boolean>
  copyMealDay: (sourceDate: string, targetDate: string, repeatUntil?: string) => Promise<boolean>
  updateMeal: (id: string, draft: MealDraft) => Promise<boolean>
  deleteMeal: (id: string) => Promise<boolean>
  createNote: (draft: NoteDraft) => Promise<boolean>
  updateNote: (id: string, draft: NoteDraft) => Promise<boolean>
  deleteNote: (id: string) => Promise<boolean>
  createFixedEntry: (draft: FixedEntryDraft) => Promise<boolean>
  updateFixedEntry: (id: string, draft: FixedEntryDraft) => Promise<boolean>
  /** Se lleva con él sus ajustes de mes, como el `on delete cascade` de la base. */
  deleteFixedEntry: (id: string) => Promise<boolean>
  /** Ajustar lo que un fijo vale **en un mes suelto**, sin tocar la referencia. */
  setFixedOverride: (fixedEntryId: string, month: string, draft: FixedOverrideDraft) => Promise<boolean>
  /** Quitar el ajuste: ese mes vuelve a valer lo que diga la plantilla. */
  clearFixedOverride: (fixedEntryId: string, month: string) => Promise<boolean>
  createBudget: (draft: BudgetDraft) => Promise<boolean>
  updateBudget: (id: string, draft: BudgetDraft) => Promise<boolean>
  /** Borra la partida. Sus gastos se quedan, sin partida. */
  deleteBudget: (id: string) => Promise<boolean>
  createExpense: (draft: ExpenseDraft) => Promise<boolean>
  /**
   * Una tanda entera (revisar un extracto). Devuelve **cuántas entraron de verdad**:
   * lo ya apuntado de otra importación se queda fuera por la restricción de la base.
   */
  createExpenses: (drafts: ExpenseDraft[]) => Promise<number | null>
  updateExpense: (id: string, draft: ExpenseDraft) => Promise<boolean>
  deleteExpense: (id: string) => Promise<boolean>
  /** Vaciar «El día a día» de un mes. No toca los fijos ni las partidas. */
  deleteExpenses: (ids: string[]) => Promise<boolean>
  createQuote: (draft: QuoteDraft) => Promise<boolean>
  updateQuote: (id: string, draft: QuoteDraft) => Promise<boolean>
  deleteQuote: (id: string) => Promise<boolean>
  setQuoteStatus: (id: string, status: QuoteStatus) => Promise<boolean>
  /** Como los demás formularios, espera la escritura y conserva el borrador si falla. */
  createDocument: (draft: DocumentDraft) => Promise<boolean>
  updateDocument: (id: string, draft: DocumentDraft) => Promise<boolean>
  /** `tambienArchivo`: además a la papelera del Drive de quien lo subió; solo lo puede pedir él. */
  deleteDocument: (id: string, opciones?: { tambienArchivo?: boolean }) => Promise<boolean>
  getDocumentUrl: (document: Document) => Promise<string>
  /**
   * Si quien mira tiene su almacenamiento conectado. `null` mientras no se ha
   * preguntado: **no entra en `reload()` a propósito**, lo piden el sheet de
   * documentos y Ajustes cuando lo necesitan.
   */
  storageConnection: StorageConnection | null
  reloadStorageConnection: () => Promise<void>
  /** A dónde lleva "Conectar Google Drive". `null` en modo demo: no se ofrece. */
  connectStorageUrl: string | null
  disconnectStorage: () => Promise<void>
}

const StoreCtx = createContext<StoreValue>(null!)

interface StoreProviderProps {
  children: React.ReactNode
  familyId: string
  familiasIniciales?: Family[]
  switchFamily: (id: string) => void
}

/**
 * Las porciones de datos que el provider sabe recargar por separado.
 *
 * Es la lista de la que sale todo lo demás: `cargadores` es un `Record` con
 * exactamente estas claves —así que añadir una porción sin su cargador no
 * compila— y las escrituras declaran cuáles tocan.
 *
 * `currentUserId` está aquí por completitud, aunque no la declare ninguna
 * escritura: quién eres no cambia por escribir nada. Se recarga solo en la carga
 * completa, que es donde importa.
 *
 * **Cómo se decide qué porciones declara una escritura nueva.** No es «la tabla
 * en la que escribo»: es esa **y todas a las que llegue el esquema por su
 * cuenta**. `supabase/schema.sql` está lleno de `on delete set null` y de
 * `on delete cascade`, y una fila que cambia sola no avisa. Se mira ahí, no aquí:
 *
 *   - borrar una cesta se lleva sus ítems (`list_items.list_id`, cascade);
 *   - borrar una partida deja a `null` el `budget_id` de los gastos **y** el de
 *     las líneas de los meses ya cerrados —dos tablas, no una—;
 *   - borrar un fijo se lleva sus ajustes de mes
 *     (`fixed_entry_overrides.fixed_entry_id`, cascade);
 *   - borrar un hijo o echar a un miembro pone su asignación a `null` en las
 *     **seis** tablas que la tienen, y por eso esas dos no declaran nada.
 *
 * Y la regla de oro: **si hay duda, no se declara.** Sin porciones se recarga
 * todo, que es exactamente lo que hacía la app antes de que esto existiera.
 * Equivocarse por declarar de menos deja un dato viejo en la pantalla de alguien;
 * equivocarse por no declarar cuesta unas consultas. No son el mismo error.
 */
export type Porcion =
  | 'family' | 'families' | 'members' | 'invites' | 'kids' | 'events' | 'tasks'
  | 'lists' | 'listItems' | 'meals' | 'notes' | 'fixedEntries' | 'fixedOverrides'
  | 'budgets' | 'expenses' | 'quotes' | 'monthPlans' | 'documents' | 'currentUserId'

/**
 * Lo que se vuelve a pedir solo, sin que nadie escriba: lo que se coordina entre dos
 * personas en el día a día.
 */
const PORCIONES_DEL_DIA: Porcion[] = ['events', 'tasks', 'lists', 'listItems', 'meals', 'notes']

/** Cada cuánto se refresca lo anterior mientras la app está a la vista. */
const CADA_CUANTO_SE_REFRESCA = 60_000
/** Lo mínimo que tiene que pasar entre dos refrescos, para que volver a la app no dispare uno cada vez. */
const ESPERA_ENTRE_REFRESCOS = 15_000

const EMPTY_SLICES = {
  families: [] as Family[],
  members: [] as FamilyMember[],
  invites: [] as FamilyInvite[],
  kids: [] as Child[],
  allEvents: [] as Event[],
  tasks: [] as Task[],
  lists: [] as List[],
  allListItems: [] as ListItem[],
  meals: [] as MealPlan[],
  notes: [] as Note[],
  fixedEntries: [] as FixedEntry[],
  fixedOverrides: [] as FixedEntryOverride[],
  budgets: [] as Budget[],
  expenses: [] as Expense[],
  quotes: [] as Quote[],
  monthPlans: [] as MonthPlan[],
  documents: [] as Document[],
}

/**
 * Cierra el mes pasado si todavía no lo estaba, y devuelve los planes buenos.
 *
 * Si hay que cerrarlo lo decide `debeCerrarseElMesPasado`; aquí solo queda el viaje
 * a la base. **Si falla, no pasa nada**: se devuelven los planes que había, y sin
 * escribir en consola (`e2e/runtime.spec.ts` tumba la suite ante cualquier
 * `console.error`).
 */
async function cerrarMesPasadoSiFalta(
  repos: Repos,
  familyId: string,
  family: Family,
  planes: MonthPlan[],
): Promise<MonthPlan[]> {
  const hoy = getLocalDateString(new Date())
  if (!debeCerrarseElMesPasado(hoy, family.created_at, planes)) return planes

  try {
    const cerrado = await repos.monthPlans.closePreviousMonth(familyId)
    return cerrado ? await repos.monthPlans.getMonthPlans(familyId) : planes
  } catch {
    return planes
  }
}

/**
 * Los mensajes del store, en el idioma del dispositivo. Se piden al fallar y no
 * al pintar, así que no hace falta `useT()` ni meter `t` en las dependencias de
 * cada `useCallback`: la cookie es la misma que lee el servidor.
 */
const mensajes = () => textosDelNavegador().comun.store

export function StoreProvider({ children, familyId, familiasIniciales, switchFamily }: StoreProviderProps) {
  const repos: Repos = IS_DEMO_MODE ? mockRepos : supabaseRepos
  const t = useT()

  const [isLoading, setIsLoading] = useState(true)
  const [hoy, setHoy] = useState(() => getLocalDateString())
  const [isSaving, setIsSaving] = useState(false)
  const [coordinador] = useState(() => crearCoordinador<Porcion>())
  const [sinActualizar] = useState(() => new Set<Porcion>())
  const [avisoSincronizacion, setAvisoSincronizacion] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [undoAction, setUndoAction] = useState<{ label: string; run: () => Promise<void> } | null>(null)
  const [family, setFamily] = useState<Family | null>(null)
  const [families, setFamilies] = useState<Family[]>(EMPTY_SLICES.families)
  const [members, setMembers] = useState<FamilyMember[]>(EMPTY_SLICES.members)
  const [invites, setInvites] = useState<FamilyInvite[]>(EMPTY_SLICES.invites)
  const [kids, setKids] = useState<Child[]>(EMPTY_SLICES.kids)
  const [allEvents, setEvents] = useState<Event[]>(EMPTY_SLICES.allEvents)
  const [tasks, setTasks] = useState<Task[]>(EMPTY_SLICES.tasks)
  const [lists, setLists] = useState<List[]>(EMPTY_SLICES.lists)
  const [allListItems, setListItems] = useState<ListItem[]>(EMPTY_SLICES.allListItems)
  const [meals, setMeals] = useState<MealPlan[]>(EMPTY_SLICES.meals)
  const [notes, setNotes] = useState<Note[]>(EMPTY_SLICES.notes)
  const [fixedEntries, setFixedEntries] = useState<FixedEntry[]>(EMPTY_SLICES.fixedEntries)
  const [fixedOverrides, setFixedOverrides] = useState<FixedEntryOverride[]>(EMPTY_SLICES.fixedOverrides)
  const [budgets, setBudgets] = useState<Budget[]>(EMPTY_SLICES.budgets)
  const [expenses, setExpenses] = useState<Expense[]>(EMPTY_SLICES.expenses)
  const [quotes, setQuotes] = useState<Quote[]>(EMPTY_SLICES.quotes)
  const [monthPlans, setMonthPlans] = useState<MonthPlan[]>(EMPTY_SLICES.monthPlans)
  const [documents, setDocuments] = useState<Document[]>(EMPTY_SLICES.documents)
  const [storageConnection, setStorageConnection] = useState<StorageConnection | null>(null)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)

  /**
   * Cómo se trae cada porción de datos: una función por porción, que devuelve lo
   * traído además de guardarlo (el cierre del mes pasado necesita leer la familia y
   * los planes, y un `setState` no se puede leer justo después). Existe para que una
   * escritura no recargue la casa entera.
   */
  const cargadores = useMemo(() => {
    function cargar<T>(porcion: Porcion, obtener: () => Promise<T>, aplicar: (valor: T) => void) {
      return (precargado?: T) => coordinador.leer(
        porcion,
        precargado === undefined ? obtener : () => Promise.resolve(precargado),
        aplicar,
      )
    }
    return {
      family: cargar('family', async () => {
        const f = await repos.family.getFamily(familyId)
        if (!f) throw new Error(mensajes().familiaNoEncontrada)
        return f
      }, setFamily),
      families: cargar('families', () => repos.family.getFamilies(), setFamilies),
      members: cargar('members', () => repos.members.getMembers(familyId), setMembers),
      invites: cargar('invites', () => repos.invites.getInvites(familyId), setInvites),
      kids: cargar('kids', () => repos.children.getKids(familyId), setKids),
      events: cargar('events', () => repos.events.getEvents(familyId), setEvents),
      tasks: cargar('tasks', () => repos.tasks.getTasks(familyId), setTasks),
      lists: cargar('lists', () => repos.lists.getLists(familyId), setLists),
      listItems: cargar('listItems', () => repos.listItems.getListItems(familyId), setListItems),
      meals: cargar('meals', () => repos.meals.getMeals(familyId), setMeals),
      notes: cargar('notes', () => repos.notes.getNotes(familyId), setNotes),
      fixedEntries: cargar('fixedEntries', () => repos.fixedEntries.getFixedEntries(familyId), setFixedEntries),
      fixedOverrides: cargar('fixedOverrides', () => repos.fixedOverrides.getFixedOverrides(familyId), setFixedOverrides),
      budgets: cargar('budgets', () => repos.budgets.getBudgets(familyId), setBudgets),
      expenses: cargar('expenses', () => repos.expenses.getExpenses(familyId), setExpenses),
      quotes: cargar('quotes', () => repos.quotes.getQuotes(familyId), setQuotes),
      monthPlans: cargar('monthPlans', () => repos.monthPlans.getMonthPlans(familyId), setMonthPlans),
      documents: cargar('documents', () => repos.documents.getDocuments(familyId), setDocuments),
      currentUserId: cargar('currentUserId', () => repos.members.getCurrentUserId(), setCurrentUserId),
    } satisfies Record<Porcion, () => Promise<unknown>>
  }, [repos, familyId, coordinador])

  /**
   * Recargar solo unas porciones, tras una escritura que se sabe qué toca. **No toca
   * `isLoading`** (es de la pantalla de arranque; para escribir está `isSaving`) y
   * **no cierra el mes pasado** (eso es de la carga inicial).
   */
  const recargarPorciones = useCallback(async (porciones: Porcion[]) => {
    await Promise.all(porciones.map(async p => {
      await cargadores[p]()
      sinActualizar.delete(p)
    }))
    if (sinActualizar.size === 0) setAvisoSincronizacion(null)
    // Igual que en la carga completa: el mock vive en memoria.
    if (IS_DEMO_MODE) store.persistAll()
  }, [cargadores, sinActualizar])

  const cargarTodo = useCallback(async (familiasLeidas?: Family[]) => {
    setIsLoading(true)
    setError(null)
    const familiaLeida = familiasLeidas?.find(familia => familia.id === familyId)

    try {
      const [familia, planesLeidos] = await Promise.all([
        cargadores.family(familiaLeida),
        cargadores.monthPlans(),
        cargadores.families(familiaLeida ? familiasLeidas : undefined),
        Promise.all(
          (Object.keys(cargadores) as Porcion[])
            .filter(p => p !== 'family' && p !== 'families' && p !== 'monthPlans')
            .map(p => cargadores[p]()),
        ),
      ])

      // El cierre del mes pasado, que da historia a Finanzas. Va aquí y no en un botón,
      // y además del cron, que puede fallar o llegar tarde (las dos llamadas son
      // idempotentes). Solo se intenta cuando falta. Si falla no es error de la app ni
      // se registra en consola (`e2e/runtime.spec.ts`).
      const planes = await cerrarMesPasadoSiFalta(repos, familyId, familia, planesLeidos)
      // Solo si el cierre ha cambiado algo: si no había nada que cerrar devuelve los mismos planes.
      if (planes !== planesLeidos) setMonthPlans(planes)

      // El mock vive en memoria: sin esto recargar la página tira lo escrito. Simétrico
      // del `loadFromStorage()` de arriba.
      if (IS_DEMO_MODE) store.persistAll()
    } catch (err) {
      setError(err instanceof Error ? mensajeDeError(err.message) : mensajes().errorCargando)
    } finally {
      setIsLoading(false)
    }
  }, [familyId, repos, cargadores])

  const reload = useCallback(() => cargarTodo(), [cargarTodo])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      // AppShell ya leyó estas familias para elegir la activa.
      void cargarTodo(familiasIniciales)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [cargarTodo, familiasIniciales])

  /**
   * **Ver lo que cambian los demás**: se vuelve a pedir lo del día a día al volver a
   * la app, al recuperar la conexión y cada minuto mientras está a la vista (no hay
   * tiempo real, a propósito).
   *
   * No corre en segundo plano ni **mientras se guarda** (una lectura anterior a una
   * escritura no puede pisarla), no toca `isLoading` y **no dice nada si falla**, ni
   * en pantalla ni en consola. En modo demo se relee `localStorage` antes de pedir,
   * por si otra pestaña escribió.
   */
  useEffect(() => {
    if (isLoading) return
    let ultimo = Date.now()
    const refrescar = () => {
      if (document.visibilityState !== 'visible' || coordinador.pendientes > 0) return
      if (Date.now() - ultimo < ESPERA_ENTRE_REFRESCOS) return
      ultimo = Date.now()
      if (IS_DEMO_MODE) store.loadFromStorage()
      recargarPorciones([...new Set([...PORCIONES_DEL_DIA, ...porcionesDeLaPantalla(window.location.pathname), ...sinActualizar])]).catch(() => {})
    }
    const intervalo = window.setInterval(refrescar, CADA_CUANTO_SE_REFRESCA)
    document.addEventListener('visibilitychange', refrescar)
    window.addEventListener('online', refrescar)
    return () => {
      window.clearInterval(intervalo)
      document.removeEventListener('visibilitychange', refrescar)
      window.removeEventListener('online', refrescar)
    }
  }, [isLoading, recargarPorciones, coordinador, sinActualizar])

  /**
   * Preguntar por la conexión de almacenamiento. Si falla no es error de la app (solo
   * se ofrece conectar) y **no se registra en consola**: `e2e/runtime.spec.ts` tumba
   * la suite ante cualquier `console.error`.
   */
  const reloadStorageConnection = useCallback(async () => {
    try {
      setStorageConnection(await repos.storageProviders.getConnection())
    } catch {
      setStorageConnection({ provider: 'google_drive', conectada: false, revocada: false, email: null, demo: false })
    }
  }, [repos])

  // La fecha cambia incluso sin nuevas lecturas. El reloj local de la próxima
  // medianoche también cubre los días de 23 o 25 horas al cambiar la hora.
  useEffect(() => {
    let aviso: number
    function actualizarFecha() {
      window.clearTimeout(aviso)
      const ahora = new Date()
      setHoy(getLocalDateString(ahora))
      const medianoche = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1)
      aviso = window.setTimeout(actualizarFecha, medianoche.getTime() - ahora.getTime())
    }
    actualizarFecha()
    document.addEventListener('visibilitychange', actualizarFecha)
    window.addEventListener('pageshow', actualizarFecha)
    return () => {
      window.clearTimeout(aviso)
      document.removeEventListener('visibilitychange', actualizarFecha)
      window.removeEventListener('pageshow', actualizarFecha)
    }
  }, [])

  // Las franjas ocultas se filtran aquí y no en cada vista, para que todas las
  // pantallas coincidan. Lo apuntado en una franja oculta sigue en `meals`.
  const mealSlots = useMemo(() => normalizeMealSlots(family?.meal_slots), [family])
  const todayMeals = useMemo(
    () => filterMealsBySlots(selectTodayMeals(meals, hoy), mealSlots),
    [meals, mealSlots, hoy],
  )
  const currentMember = useMemo(
    () => (currentUserId ? members.find(m => m.user_id === currentUserId) ?? null : null),
    [members, currentUserId],
  )
  const pendingTasks = useMemo(() => selectPendingTasks(tasks), [tasks])
  const pendingItems = useMemo(() => selectPendingItems(allListItems, lists), [allListItems, lists])

  /**
   * Toda escritura pasa por aquí: marca que hay algo en curso, recarga al terminar y
   * deja el fallo en `error`. Devuelve lo que devolviera la acción, o `fallback` si
   * falló la escritura (crear un evento necesita su resultado para llevar la vista a
   * su fecha). Un fallo de lectura posterior conserva ese resultado: se avisa y se
   * reintenta solo la lectura. Las demás escrituras usan `runMutation`.
   */
  const runMutationWith = useCallback(async <T,>(
    action: () => Promise<T>,
    fallback: T,
    mensaje: string,
    porciones?: Porcion[],
  ): Promise<T> => {
    setError(null)
    setUndoAction(null)
    const afectadas = porciones ?? Object.keys(cargadores) as Porcion[]
    const resultado = await coordinador.escribir(
      action,
      () => recargarPorciones(afectadas),
      afectadas,
      cantidad => setIsSaving(cantidad > 0),
    )
    if (!resultado.guardado) {
      setError(resultado.error instanceof Error ? mensajeDeError(resultado.error.message) : mensaje)
      return fallback
    }
    if ('errorDeLectura' in resultado) {
      for (const porcion of afectadas) sinActualizar.add(porcion)
      setAvisoSincronizacion(mensajes().guardadoSinActualizar)
    }
    return resultado.valor
  }, [cargadores, coordinador, recargarPorciones, sinActualizar])

  /** El caso corriente devuelve si se guardó, para decidir cuándo cerrar el formulario. */
  const runMutation = useCallback(
    (action: () => Promise<unknown>, porciones?: Porcion[]): Promise<boolean> =>
      runMutationWith<boolean>(async () => { await action(); return true }, false, mensajes().noSeGuardo, porciones),
    [runMutationWith],
  )

  const restauraciones = useMemo(
    () => crearRestauraciones(repos, familyId, runMutation),
    [repos, familyId, runMutation],
  )

  const value = useMemo<StoreValue | null>(() => {
    if (!family) return null

    return {
      isLoading,
      isSaving,
      error,
      avisoSincronizacion,
      clearError: () => { setError(null); setAvisoSincronizacion(null) },
      undoLabel: undoAction?.label ?? null,
      undo: async () => {
        const accion = undoAction
        setUndoAction(null)
        if (accion) await accion.run()
      },
      clearUndo: () => setUndoAction(null),
      reload,
      activeFamilyId: familyId,
      families,
      switchFamily,
      family,
      members,
      currentMember,
      invites,
      kids,
      allEvents,
      tasks,
      lists,
      allListItems,
      meals,
      notes,
      fixedEntries,
      fixedOverrides,
      budgets,
      expenses,
      quotes,
      monthPlans,
      documents,
      mealSlots,
      hoy,
      todayMeals,
      pendingTasks,
      pendingItems,
      // Cambiar de familia remonta el provider: estas escrituras no recargan los
      // datos de la que se deja.
      createFamily: (name: string) => runMutation(async () => {
        const created = await repos.family.createFamily(name)
        switchFamily(created.id)
      }, []),
      deleteFamily: () => runMutation(async () => {
        const otra = families.find(f => f.id !== familyId)
        if (!otra) throw new Error(mensajes().unicaFamilia)
        await repos.family.deleteFamily(familyId)
        switchFamily(otra.id)
      }, []),
      // El nombre se ve en Ajustes y en el selector de la cabecera (`families`).
      updateFamilyName: (name: string) =>
        runMutation(() => repos.family.setFamilyName(familyId, name), ['family', 'families']),
      // `todayMeals` filtra en memoria lo de una franja apagada, así que `meals` no hace falta.
      updateMealSlots: (slots: MealSlot[]) =>
        runMutation(() => repos.family.setFamilyMealSlots(familyId, slots), ['family']),
      // Solo `family`: la ciudad es una columna de la familia y nada más depende de ella.
      updateWeatherPlace: (lugar: LugarDelTiempo | null) =>
        runMutation(() => repos.family.setFamilyWeather(familyId, lugar), ['family']),
      inviteMember: (email: string) => runMutation(() => repos.invites.createInvite(familyId, email), ['invites']),
      updateMember: (id: string, name: string, color: string | null) =>
        runMutation(() => repos.members.updateMemberProfile(id, name, color), ['members']),
      updateMemberRole: (id: string, role: 'admin' | 'member') =>
        runMutation(() => repos.members.updateMemberRole(id, role), ['members']),
      // **Sin porciones, recarga completa, y es a propósito.** Echar a alguien deja su
      // `member_id` a `null` en media base; declarar la lista copiaría a mano los
      // `on delete set null` del esquema.
      removeMember: (id: string) => runMutation(() => repos.members.removeMember(id)),
      cancelInvite: (id: string) => runMutation(() => repos.invites.cancelInvite(id), ['invites']),
      createKid: (draft: ChildDraft) => runMutation(() => repos.children.createKid(familyId, draft), ['kids']),
      updateKid: (id: string, draft: ChildDraft) => runMutation(() => repos.children.updateKid(id, draft), ['kids']),
      // Recarga completa por lo mismo que `removeMember`: borrar un hijo pone su `child_id` a `null`.
      deleteKid: (id: string) => runMutation(() => repos.children.deleteKid(id)),
      // Los eventos devuelven lo creado (la vista salta a esa fecha), por eso usan
      // `runMutationWith`, con el tipo a mano: `null` y `[]` no dicen de qué son.
      createEvent: (draft: EventDraft) =>
        runMutationWith<Event | null>(
          () => repos.events.createEvent(familyId, draft),
          null,
          mensajes().noSeCreoEvento,
          ['events'],
        ),
      createEventSeries: (draft: EventDraft, weekdays: number[], endDate: string, everyWeeks?: number) =>
        runMutationWith<Event[]>(
          () => repos.events.createEventSeries(familyId, draft, weekdays, endDate, everyWeeks),
          [],
          mensajes().noSeCreoSerie,
          ['events'],
        ),
      createYearlySeries: (draft: EventDraft, endYear: number) =>
        runMutationWith<Event[]>(
          () => repos.events.createYearlySeries(familyId, draft, endYear),
          [],
          mensajes().noSeCreoSerie,
          ['events'],
        ),
      // Un cumpleaños o un «cada año» son una fila por año: si es de una serie anual
      // se edita la serie entera; una semanal sigue siendo una ocurrencia.
      updateEvent: (id: string, draft: EventDraft) => {
        const grupo = allEvents.find(e => e.id === id)?.recurrence_group_id
        const serieAnual = !!grupo && isYearlySeries(allEvents.filter(e => e.recurrence_group_id === grupo).map(e => e.start_at))
        return runMutation(
          () => serieAnual ? repos.events.updateYearlySeries(grupo, draft) : repos.events.updateEvent(id, draft),
          ['events'],
        )
      },
      deleteEvent: async (id: string) => {
        const previo = allEvents.find(e => e.id === id)
        const hecho = await runMutation(() => repos.events.deleteEvent(id), ['events'])
        if (hecho && previo && !previo.recurrence_group_id) {
          setUndoAction({ label: mensajes().eventoEliminado, run: () => restauraciones.eventoEliminado(previo) })
        }
        return hecho
      },
      deleteEventSeries: (groupId: string) => runMutation(() => repos.events.deleteEventSeries(groupId), ['events']),
      createTask: (draft: TaskDraft) =>
        runMutationWith<boolean>(
          async () => { await repos.tasks.createTask(familyId, draft); return true },
          false,
          mensajes().noSeGuardo,
          ['tasks'],
        ),
      updateTask: (id: string, draft: TaskDraft) =>
        runMutationWith<boolean>(
          async () => { await repos.tasks.updateTask(id, draft); return true },
          false,
          mensajes().noSeGuardo,
          ['tasks'],
        ),
      deleteTask: async (id: string) => {
        const previa = tasks.find(t => t.id === id)
        const hecho = await runMutationWith<boolean>(
          async () => { await repos.tasks.deleteTask(id); return true }, false, mensajes().noSeGuardo, ['tasks'],
        )
        if (hecho && previa) setUndoAction({ label: mensajes().tareaEliminada, run: () => restauraciones.tareaEliminada(previa) })
        return hecho
      },
      // Se guarda cómo estaba antes para poder devolverla: marcar es lo más fácil de
      // hacer sin querer.
      //
      // El aviso cuenta lo que ha pasado de verdad (27-12-2026): con una que se repite,
      // «Hecho» a secas no decía que la tarea seguía ahí, para mañana. La fecha es la que
      // devuelve el repositorio, no una calculada en la pantalla.
      toggleTask: async (id: string) => {
        const previo = tasks.find(t => t.id === id)
        const resultado = await runMutationWith<ResultadoDeMarcar | null>(
          () => repos.tasks.toggleTask(id), null, mensajes().noSeGuardo, ['tasks'],
        )
        if (resultado && previo) {
          const m = mensajes()
          const label = textoAlMarcar(queHizoMarcar(previo, resultado), getLocalDateString(), { hecho: m.hecho, ...m.alMarcar }, localeDeFechas(idiomaDelNavegador()))
          setUndoAction({ label, run: () => restauraciones.tarea(previo) })
        }
        return resultado !== null
      },
      createList: (draft: ListDraft) => runMutation(() => repos.lists.createList(familyId, draft), ['lists']),
      updateList: (id: string, draft: ListDraft) => runMutation(() => repos.lists.updateList(id, draft), ['lists']),
      // Borrar una cesta se lleva sus ítems por cascada: son dos tablas contadas, a
      // diferencia de la cascada de un hijo o un miembro (seis y abiertas).
      deleteList: (id: string) => runMutation(() => repos.lists.deleteList(id), ['lists', 'listItems']),
      createListItem: (listId: string, draft: ListItemDraft) =>
        runMutation(() => repos.listItems.createListItem(listId, familyId, draft), ['listItems']),
      updateListItem: (id: string, draft: ListItemDraft) =>
        runMutation(() => repos.listItems.updateListItem(id, draft), ['listItems']),
      deleteListItem: async (id: string) => {
        const previo = allListItems.find(i => i.id === id)
        const hecho = await runMutationWith<boolean>(
          async () => { await repos.listItems.deleteListItem(id); return true }, false, mensajes().noSeGuardo, ['listItems'],
        )
        if (hecho && previo) setUndoAction({ label: mensajes().itemEliminado, run: () => restauraciones.itemEliminado(previo) })
        return hecho
      },
      // El gesto más repetido de la app (el súper, con el móvil en una mano): con
      // «Deshacer», como una tarea, porque se toca sin querer; y el aviso dice qué producto.
      toggleListItem: async (id: string) => {
        const previo = allListItems.find(i => i.id === id)
        const hecho = await runMutationWith<boolean>(
          async () => { await repos.listItems.toggleListItem(id); return true }, false, mensajes().noSeGuardo, ['listItems'],
        )
        if (hecho && previo) {
          const m = mensajes()
          setUndoAction({ label: previo.completed ? m.vuelveAFaltar(previo.text) : m.yaLoTeneis(previo.text), run: () => restauraciones.marcaDeItem(previo) })
        }
        return hecho
      },
      reabrirItemDeLista: (id: string, listaId: string) =>
        runMutation(() => repos.listItems.reabrirItemDeLista(id, listaId), ['listItems']),
      setListItemQuantity: (id: string, quantity: number) =>
        runMutation(() => repos.listItems.setListItemQuantity(id, quantity), ['listItems']),
      createMeal: (draft: MealDraft) => runMutation(() => repos.meals.createMeal(familyId, draft), ['meals']),
      copyMealDay: (sourceDate: string, targetDate: string, repeatUntil?: string) =>
        runMutation(() => repos.meals.copyMealDay(familyId, sourceDate, targetDate, repeatUntil), ['meals']),
      updateMeal: (id: string, draft: MealDraft) => runMutation(() => repos.meals.updateMeal(id, draft), ['meals']),
      deleteMeal: async (id: string) => {
        const previa = meals.find(m => m.id === id)
        const hecho = await runMutation(() => repos.meals.deleteMeal(id), ['meals'])
        if (hecho && previa) setUndoAction({ label: mensajes().comidaEliminada, run: () => restauraciones.comidaEliminada(previa) })
        return hecho
      },
      createNote: (draft: NoteDraft) => runMutation(() => repos.notes.createNote(familyId, draft), ['notes']),
      updateNote: (id: string, draft: NoteDraft) => runMutation(() => repos.notes.updateNote(id, draft), ['notes']),
      deleteNote: async (id: string) => {
        const previa = notes.find(n => n.id === id)
        const hecho = await runMutationWith<boolean>(
          async () => { await repos.notes.deleteNote(id); return true }, false, mensajes().noSeGuardo, ['notes'],
        )
        if (hecho && previa) setUndoAction({ label: mensajes().notaEliminada, run: () => restauraciones.notaEliminada(previa) })
        return hecho
      },
      // Fijos y partidas no tocan lo apuntado: no recargan `expenses` ni `monthPlans`
      // (la plantilla del mes en curso se calcula en memoria y la de un mes cerrado
      // está congelada).
      createFixedEntry: (draft: FixedEntryDraft) =>
        runMutation(() => repos.fixedEntries.createFixedEntry(familyId, draft), ['fixedEntries']),
      updateFixedEntry: (id: string, draft: FixedEntryDraft) =>
        runMutation(() => repos.fixedEntries.updateFixedEntry(id, draft), ['fixedEntries']),
      // Dos porciones: el fijo se lleva sus ajustes de mes (`on delete cascade`).
      deleteFixedEntry: (id: string) =>
        runMutation(() => repos.fixedEntries.deleteFixedEntry(id), ['fixedEntries', 'fixedOverrides']),
      setFixedOverride: (fixedEntryId: string, month: string, draft: FixedOverrideDraft) =>
        runMutation(
          () => repos.fixedOverrides.setFixedOverride(familyId, fixedEntryId, month, draft),
          ['fixedOverrides'],
        ),
      clearFixedOverride: (fixedEntryId: string, month: string) =>
        runMutation(
          () => repos.fixedOverrides.clearFixedOverride(fixedEntryId, month),
          ['fixedOverrides'],
        ),
      createBudget: (draft: BudgetDraft) => runMutation(() => repos.budgets.createBudget(familyId, draft), ['budgets']),
      updateBudget: (id: string, draft: BudgetDraft) => runMutation(() => repos.budgets.updateBudget(id, draft), ['budgets']),
      // Borrar una partida deja sus gastos **sin partida** y pone a `null` el `budget_id`
      // de las líneas de los meses cerrados (`on delete set null`): sin recargar
      // `monthPlans`, las dos sumas de un mes cerrado dejarían de cuadrar
      // (`resumenPartidas` cruza `partida.budgetId` con `expense.budget_id`).
      deleteBudget: (id: string) =>
        runMutation(() => repos.budgets.deleteBudget(id), ['budgets', 'expenses', 'monthPlans']),
      createExpense: (draft: ExpenseDraft) => runMutation(() => repos.expenses.createExpense(familyId, draft), ['expenses']),
      createExpenses: (drafts: ExpenseDraft[]) => runMutationWith<number | null>(
        async () => (await repos.expenses.createExpenses(familyId, drafts)).length,
        null,
        mensajes().noSeApuntaronMovimientos,
        ['expenses'],
      ),
      updateExpense: (id: string, draft: ExpenseDraft) => runMutation(() => repos.expenses.updateExpense(id, draft), ['expenses']),
      deleteExpense: async (id: string) => {
        const previo = expenses.find(e => e.id === id)
        const hecho = await runMutation(() => repos.expenses.deleteExpense(id), ['expenses'])
        if (hecho && previo) setUndoAction({ label: mensajes().apunteEliminado, run: () => restauraciones.apunteEliminado(previo) })
        return hecho
      },
      deleteExpenses: (ids: string[]) => runMutation(() => repos.expenses.deleteExpenses(ids), ['expenses']),
      createQuote: (draft: QuoteDraft) => runMutation(() => repos.quotes.createQuote(familyId, draft), ['quotes']),
      updateQuote: (id: string, draft: QuoteDraft) => runMutation(() => repos.quotes.updateQuote(id, draft), ['quotes']),
      deleteQuote: async (id: string) => {
        const previo = quotes.find(q => q.id === id)
        const hecho = await runMutation(() => repos.quotes.deleteQuote(id), ['quotes'])
        if (hecho && previo) setUndoAction({ label: mensajes().pedidoEliminado, run: () => restauraciones.pedidoEliminado(previo) })
        return hecho
      },
      setQuoteStatus: (id: string, status: QuoteStatus) =>
        runMutation(() => repos.quotes.setQuoteStatus(id, status), ['quotes']),
      closeMonthNow: (month: string) => runMutation(() => repos.monthPlans.closeMonthNow(familyId, month), ['monthPlans']),
      reopenMonth: (month: string) => runMutation(() => repos.monthPlans.reopenMonth(familyId, month), ['monthPlans']),
      emptyMonth: (month: string) => runMutation(() => repos.monthPlans.emptyMonth(familyId, month), ['monthPlans']),
      createDocument: (draft: DocumentDraft) =>
        runMutationWith(
          async () => { await repos.documents.createDocument(familyId, draft); return true },
          false,
          mensajes().noSeGuardoDocumento,
          ['documents'],
        ),
      updateDocument: (id: string, draft: DocumentDraft) =>
        runMutationWith(
          async () => { await repos.documents.updateDocument(id, draft); return true },
          false,
          mensajes().noSeGuardoDocumento,
          ['documents'],
        ),
      deleteDocument: (id: string, opciones?: { tambienArchivo?: boolean }) =>
        runMutation(() => repos.documents.deleteDocument(id, opciones), ['documents']),
      getDocumentUrl: (document: Document) => repos.documents.getDownloadUrl(document),
      storageConnection,
      reloadStorageConnection,
      connectStorageUrl: repos.storageProviders.connectUrl(),
      disconnectStorage: async () => {
        await repos.storageProviders.disconnect()
        await reloadStorageConnection()
      },
    }
  }, [
    isLoading,
    isSaving,
    error,
    avisoSincronizacion,
    reload,
    familyId,
    families,
    switchFamily,
    family,
    members,
    currentMember,
    invites,
    kids,
    allEvents,
    tasks,
    lists,
    allListItems,
    meals,
    notes,
    fixedEntries,
    fixedOverrides,
    budgets,
    expenses,
    quotes,
    monthPlans,
    documents,
    mealSlots,
    hoy,
    todayMeals,
    pendingTasks,
    pendingItems,
    repos,
    runMutation,
    runMutationWith,
    undoAction,
    restauraciones,
    storageConnection,
    reloadStorageConnection,
  ])

  if (isLoading && !value) {
    return <CargandoFarpi />
  }

  if (!value) {
    return (
      <ErrorDeArranque
        title={t.arranque.noSePudoCargarLaFamilia}
        description={error ?? t.arranque.revisaLaSesion}
      />
    )
  }

  return (
    <StoreCtx.Provider value={value}>
      {children}
    </StoreCtx.Provider>
  )
}

export function useStore(): StoreValue {
  return useContext(StoreCtx)
}
