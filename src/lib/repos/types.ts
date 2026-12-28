import type {
  Family, FamilyMember, FamilyInvite, Child, Event, Task,
  MealPlan, MealSlot, List, ListItem, Document, Note,
  Budget, Expense, FixedEntry, FixedEntryOverride, Quote, MonthPlan,
  ChildDraft, EventDraft, TaskDraft, MealDraft,
  ListDraft, ListItemDraft, DocumentDraft, NoteDraft, StorageConnection,
  BudgetDraft, ExpenseDraft, FixedEntryDraft, FixedOverrideDraft, QuoteDraft,
} from '@/types'
import type { LugarDelTiempo } from '../tiempo'
import type { ResultadoDeMarcar } from '../marcar-tarea'

// ─── Contratos de repositorios ─────────────────────────────────────────────────
// Cada repo expone operaciones async. La implementación actual es mock;
// se sustituirá por llamadas Supabase sin cambiar los contratos.

export interface FamilyRepo {
  getFamily(familyId: string): Promise<Family | undefined>
  getFamilies(): Promise<Family[]>
  setFamilyName(familyId: string, name: string): Promise<Family>
  /** Qué franjas de comida se ven. Nunca deja la familia sin ninguna. */
  setFamilyMealSlots(familyId: string, slots: MealSlot[]): Promise<Family>
  /**
   * La ciudad del tiempo, o `null` para quitarla. Solo un admin (la policy de
   * update de `families`). Rechaza un lugar que no sea válido (`lugarValido`).
   */
  setFamilyWeather(familyId: string, lugar: LugarDelTiempo | null): Promise<Family>
  createFamily(name: string): Promise<Family>
  /**
   * Cierra la familia y se lleva todo lo suyo. Solo un admin, y nunca la última
   * que le queda a quien la borra: la app siempre trabaja dentro de una familia.
   */
  deleteFamily(familyId: string): Promise<void>
}

export interface MembersRepo {
  getMembers(familyId: string): Promise<FamilyMember[]>
  /**
   * Quién está mirando la app. Se usa para reconocer su propia fila entre los
   * miembros de la familia (la del menú de cuenta), no para decidir permisos:
   * eso lo hace la RLS. Devuelve `null` si no se puede saber, y entonces la UI
   * se queda sin nombre pero no se rompe.
   */
  getCurrentUserId(): Promise<string | null>
  updateMemberProfile(id: string, name: string, color: string | null): Promise<void>
  updateMemberRole(id: string, role: 'admin' | 'member'): Promise<void>
  removeMember(id: string): Promise<void>
}

export interface InvitesRepo {
  getInvites(familyId: string): Promise<FamilyInvite[]>
  createInvite(familyId: string, email: string): Promise<FamilyInvite>
  cancelInvite(id: string): Promise<void>
}

export interface ChildrenRepo {
  getKids(familyId: string): Promise<Child[]>
  createKid(familyId: string, draft: ChildDraft): Promise<Child>
  updateKid(id: string, draft: ChildDraft): Promise<void>
  deleteKid(id: string): Promise<void>
}

export interface EventsRepo {
  getEvents(familyId: string): Promise<Event[]>
  createEvent(familyId: string, draft: EventDraft): Promise<Event>
  /** `everyWeeks`: cada cuántas semanas (1 por defecto, 2 = una sí y una no). */
  createEventSeries(familyId: string, draft: EventDraft, weekdays: number[], endDate: string, everyWeeks?: number): Promise<Event[]>
  createYearlySeries(familyId: string, draft: EventDraft, endYear: number): Promise<Event[]>
  updateEvent(id: string, draft: EventDraft): Promise<void>
  /**
   * Cambia **toda** una serie anual con lo que dice el borrador: título, persona,
   * año de nacimiento y día del año. Cada fila conserva su año: la fecha del
   * borrador solo aporta el mes y el día.
   */
  updateYearlySeries(groupId: string, draft: EventDraft): Promise<void>
  deleteEvent(id: string): Promise<void>
  deleteEventSeries(groupId: string): Promise<void>
}

export interface TasksRepo {
  getTasks(familyId: string): Promise<Task[]>
  createTask(familyId: string, draft: TaskDraft): Promise<Task>
  updateTask(id: string, draft: TaskDraft): Promise<void>
  deleteTask(id: string): Promise<void>
  /**
   * Marca o desmarca, y devuelve **cómo ha quedado**: una que se repite no se cierra,
   * se va a su siguiente fecha, y el aviso de «Deshacer» dice cuál a partir de esto
   * (`lib/marcar-tarea.ts`), no de una cuenta hecha aparte en la pantalla.
   */
  toggleTask(id: string): Promise<ResultadoDeMarcar>
}

export interface ListsRepo {
  getLists(familyId: string): Promise<List[]>
  createList(familyId: string, draft: ListDraft): Promise<List>
  updateList(id: string, draft: ListDraft): Promise<void>
  deleteList(id: string): Promise<void>
}

export interface ListItemsRepo {
  getListItems(familyId: string): Promise<ListItem[]>
  createListItem(listId: string, familyId: string, draft: ListItemDraft): Promise<ListItem>
  updateListItem(id: string, draft: ListItemDraft): Promise<void>
  deleteListItem(id: string): Promise<void>
  toggleListItem(id: string): Promise<void>
  /** Volver a pedir un producto del catálogo. Si ya estaba pendiente, no cambia. */
  reabrirItemDeLista(id: string, listaId: string): Promise<void>
  /**
   * Cambiar solo las unidades, sin pasar por el draft entero.
   *
   * Los botones de más y de menos viven en la propia fila y no abren nada, así
   * que no tienen a mano el texto ni la lista destino: pedir un `ListItemDraft`
   * completo obligaría a la vista a rearmarlo en cada toque. Es el mismo caso
   * que `toggleListItem`.
   */
  setListItemQuantity(id: string, quantity: number): Promise<void>
}

export interface NotesRepo {
  getNotes(familyId: string): Promise<Note[]>
  createNote(familyId: string, draft: NoteDraft): Promise<Note>
  updateNote(id: string, draft: NoteDraft): Promise<void>
  deleteNote(id: string): Promise<void>
}

/**
 * La plantilla: ingresos y gastos que se repiten sin apuntarlos. No hay nada que
 * generar ni ninguna fecha que pasar: se leen enteros y la pantalla los suma.
 */
export interface FixedEntriesRepo {
  getFixedEntries(familyId: string): Promise<FixedEntry[]>
  createFixedEntry(familyId: string, draft: FixedEntryDraft): Promise<FixedEntry>
  updateFixedEntry(id: string, draft: FixedEntryDraft): Promise<void>
  /** Se lleva por delante los ajustes de mes del fijo (`on delete cascade`). */
  deleteFixedEntry(id: string): Promise<void>
}

/**
 * Los ajustes de un fijo en un mes suelto: la limpieza que en septiembre fueron
 * 150 y no los 120 de siempre.
 *
 * **Solo se guarda lo que se sale de lo normal.** Un mes sin fila vale lo que
 * diga la plantilla, así que quitar el ajuste es borrar la fila y no escribir la
 * referencia otra vez: son dos cosas distintas y la segunda dejaría el mes
 * congelado en el importe de hoy.
 *
 * `setFixedOverride` es un **upsert por fijo y mes** —la base lo garantiza con un
 * `unique`—, así que quien llama no tiene que preguntar antes si ya había uno. Y
 * `clearFixedOverride` es idempotente: quitar lo que no está no es un error.
 */
export interface FixedOverridesRepo {
  getFixedOverrides(familyId: string): Promise<FixedEntryOverride[]>
  setFixedOverride(
    familyId: string,
    fixedEntryId: string,
    month: string,
    draft: FixedOverrideDraft,
  ): Promise<void>
  clearFixedOverride(fixedEntryId: string, month: string): Promise<void>
}

/**
 * Las partidas de gasto al mes. Borrar una **no borra sus apuntes**: se quedan
 * sin partida (`budget_id` a null, que es lo que hace la clave ajena en la base),
 * porque el dinero se gastó igual. El mock tiene que hacer lo mismo.
 */
export interface BudgetsRepo {
  getBudgets(familyId: string): Promise<Budget[]>
  createBudget(familyId: string, draft: BudgetDraft): Promise<Budget>
  updateBudget(id: string, draft: BudgetDraft): Promise<void>
  deleteBudget(id: string): Promise<void>
}

/**
 * Los apuntes: gastos e ingresos con fecha. Un ingreso llega **siempre** con
 * `budget_id` a null —una partida mide gasto—, y las dos implementaciones tienen
 * que forzarlo, no confiar en que el formulario lo haya hecho.
 */
export interface ExpensesRepo {
  getExpenses(familyId: string): Promise<Expense[]>
  createExpense(familyId: string, draft: ExpenseDraft): Promise<Expense>
  /**
   * Varios de una vez, que es como llega lo que se importa de un extracto:
   * cuarenta apuntes son cuarenta viajes si se hacen de uno en uno, y a la mitad
   * del camino el móvil se queda sin cobertura y nadie sabe por dónde iba.
   *
   * **Lo que ya esté apuntado se ignora en silencio** en vez de reventar la
   * tanda: la base no deja repetir `import_ref` dentro de una familia, y lo
   * normal es que en la segunda importación del mes la mitad de las filas ya
   * estén. Devuelve solo las que entraron de verdad.
   */
  createExpenses(familyId: string, drafts: ExpenseDraft[]): Promise<Expense[]>
  updateExpense(id: string, draft: ExpenseDraft): Promise<void>
  deleteExpense(id: string): Promise<void>
  /**
   * Varios de una vez: los apuntes de un mes que se vacía entero. Va aparte de
   * `deleteExpense` por lo mismo que `createExpenses`, y aquí pesa más: cuarenta
   * borrados de uno en uno pueden quedarse a medias y dejar el mes en un estado
   * que nadie pidió, ni el de antes ni el de después.
   */
  deleteExpenses(ids: string[]): Promise<void>
}

export interface QuotesRepo {
  getQuotes(familyId: string): Promise<Quote[]>
  createQuote(familyId: string, draft: QuoteDraft): Promise<Quote>
  updateQuote(id: string, draft: QuoteDraft): Promise<void>
  deleteQuote(id: string): Promise<void>
  /**
   * Aceptar o descartar sin abrir el formulario entero. Es el gesto que se hace
   * desde la propia fila —el mismo caso que `toggleTask`—: decidir entre tres
   * presupuestos no debería obligar a pasar por un sheet con seis campos.
   */
  setQuoteStatus(id: string, status: Quote['status']): Promise<void>
}

export interface MealsRepo {
  getMeals(familyId: string): Promise<MealPlan[]>
  createMeal(familyId: string, draft: MealDraft): Promise<MealPlan>
  updateMeal(id: string, draft: MealDraft): Promise<void>
  deleteMeal(id: string): Promise<void>
  copyMealDay(familyId: string, sourceDate: string, targetDate: string, repeatUntil?: string): Promise<void>
}

/**
 * Los meses cerrados. **No se editan: se cierran y se reabren, nada más.**
 *
 * No hay `create` ni `update` de una línea suelta, y no es una omisión que
 * rellenar más adelante: lo que hace que un mes cerrado signifique algo es que la
 * app no pueda reescribirlo. Lo único que se puede hacer es congelar la plantilla
 * entera de un mes, deshacerlo mientras siga siendo el mes en curso, o dejar un
 * mes pasado a cero cuando lo que se le guardó no fue lo que se vivió.
 *
 * Las tres devuelven **si han hecho algo**, no el plan: con eso quien llama sabe
 * si tiene que recargar. Las tres son idempotentes.
 */
export interface MonthPlansRepo {
  getMonthPlans(familyId: string): Promise<MonthPlan[]>
  /** El cierre automático del mes que acaba de terminar. Lo llama la app al cargar. */
  closePreviousMonth(familyId: string): Promise<boolean>
  /**
   * Cerrar un mes **a mano y antes de tiempo**, para poder tocar la plantilla sin
   * que el cambio caiga en el mes en curso. Acepta el mes actual; rechaza los que
   * aún no han llegado.
   */
  closeMonthNow(familyId: string, month: string): Promise<boolean>
  /**
   * Deshacer un cierre anticipado. **Solo vale para el mes en curso**: un mes
   * terminado no se reabre nunca, que es lo que sostiene todo lo demás.
   */
  reopenMonth(familyId: string, month: string): Promise<boolean>
  /**
   * **Poner a cero un mes pasado** que se cerró con lo que no vivió (03-09-2026).
   * Vacía el plan en vez de borrarlo, porque sin cabecera el cierre automático lo
   * cerraría otra vez en la siguiente carga. Los apuntes no se tocan.
   */
  emptyMonth(familyId: string, month: string): Promise<boolean>
}

export interface DocumentsRepo {
  getDocuments(familyId: string): Promise<Document[]>
  createDocument(familyId: string, draft: DocumentDraft): Promise<Document>
  updateDocument(id: string, draft: DocumentDraft): Promise<void>
  /**
   * Quita la ficha de Farpi. Con `tambienArchivo`, además manda el archivo a la papelera del Drive de quien lo
   * subió, y **solo puede pedirlo él** (lo comprueba el servidor): ver `DELETE /api/documents/[id]`.
   */
  deleteDocument(id: string, opciones?: { tambienArchivo?: boolean }): Promise<void>
  /**
   * A dónde ir para ver el archivo. Ya no es una URL firmada del proveedor sino
   * una ruta de la propia app (`/api/documents/{id}/file`): los archivos viven en
   * el Drive de quien los sube y los sirve Farpi, no Google. Comprueba antes que
   * el archivo siga estando, para poder fallar con un mensaje y no con una
   * pestaña en blanco.
   */
  getDownloadUrl(document: Document): Promise<string>
}

/**
 * La conexión de **quien está usando la app** con su almacenamiento.
 *
 * Es lo único de todo esto que la interfaz necesita saber, y por eso es tan
 * pequeño: si hay que enseñar el botón de conectar, a dónde lleva ese botón y
 * cómo se deshace. Ni un token asoma por aquí. Casi nadie de la familia verá
 * nunca esta parte — solo hace falta para subir, no para mirar.
 */
export interface StorageProvidersRepo {
  getConnection(): Promise<StorageConnection>
  /**
   * A dónde navegar para conectar. `null` cuando no hay nada que conectar (modo
   * demo), que es lo que la interfaz usa para no ofrecerlo.
   */
  connectUrl(): string | null
  disconnect(): Promise<void>
}

// ─── Aggregate ────────────────────────────────────────────────────────────────

/**
 * La aceptación de los Términos de servicio de quien está usando la app (28-12-2026). No es de una familia sino
 * de la cuenta: la pide `PuertaDeTerminos` antes de dejar usar nada, y la base la exige para crear una familia
 * o entrar en una.
 */
export interface LegalRepo {
  terminosAceptados(version: string): Promise<boolean>
  aceptarTerminos(version: string): Promise<void>
}

export interface Repos {
  legal: LegalRepo
  family: FamilyRepo
  members: MembersRepo
  invites: InvitesRepo
  children: ChildrenRepo
  events: EventsRepo
  tasks: TasksRepo
  lists: ListsRepo
  listItems: ListItemsRepo
  meals: MealsRepo
  notes: NotesRepo
  fixedEntries: FixedEntriesRepo
  fixedOverrides: FixedOverridesRepo
  budgets: BudgetsRepo
  expenses: ExpensesRepo
  quotes: QuotesRepo
  monthPlans: MonthPlansRepo
  documents: DocumentsRepo
  storageProviders: StorageProvidersRepo
}
