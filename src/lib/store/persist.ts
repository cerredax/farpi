import { db } from './db'
import { crearDemo } from './demo'
import { getLocalDateString } from '../date-utils'

/** Exportada para la suite e2e (`e2e/demo.ts`), que siembra la demo con ella. */
export const STORAGE_KEY = 'farpi_store_v1'
/**
 * Cómo se llamaba la clave cuando la app era Nido (31-08-2026). Se lee una vez y
 * se borra: sin esto, el rebranding vaciaba el modo demo de todo el que lo
 * tuviera abierto, y el modo demo es el fallback sin credenciales.
 *
 * Es de usar y tirar. Se puede quitar cuando nadie quede con la clave vieja —de
 * la familia, dos navegadores— y se lleve consigo `migrarClaveVieja`.
 */
const STORAGE_KEY_NIDO = 'nido_store_v1'

/** Trae lo que hubiera bajo la clave vieja y la retira. Silenciosa a propósito. */
function migrarClaveVieja(): void {
  try {
    if (localStorage.getItem(STORAGE_KEY)) {
      localStorage.removeItem(STORAGE_KEY_NIDO)
      return
    }
    const viejo = localStorage.getItem(STORAGE_KEY_NIDO)
    if (viejo) localStorage.setItem(STORAGE_KEY, viejo)
    localStorage.removeItem(STORAGE_KEY_NIDO)
  } catch { /* ignore */ }
}
/**
 * Exportada por lo mismo que la clave: lo que la suite siembra lleva esta versión y no un número escrito a mano. Con
 * el número a mano, el día que esta subiera la app tiraría lo sembrado por viejo (abajo, en `loadFromStorage`) y el
 * test correría con la demo de siempre en vez de con lo que quería probar.
 */
export const SCHEMA_VER  = 20 // v20: la familia trae la ciudad del tiempo (`weather_city`, `weather_lat`, `weather_lon`)
// v19: los eventos traen `remind_before_minutes`, la antelación del aviso
// v18: los apuntes traen `import_ref`, de dónde salieron

/** Solo las demos interactivas nuevas guardan el día en que se estrenaron. */
export let fechaDeDemo: string | null = null

export function loadFromStorage(): void {
  if (typeof window === 'undefined') return
  migrarClaveVieja()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      if (process.env.NEXT_PUBLIC_DEMO_FIJA === '1') return
      const hoy = new Date()
      Object.assign(db, crearDemo(hoy))
      fechaDeDemo = getLocalDateString(hoy)
      persistAll()
      return
    }
    const d = JSON.parse(raw)

    if (!d._v || d._v < SCHEMA_VER) {
      localStorage.removeItem(STORAGE_KEY)
      return
    }

    fechaDeDemo = typeof d.fechaDeDemo === 'string' ? d.fechaDeDemo : null
    if (Array.isArray(d.families))  db.families  = d.families
    if (Array.isArray(d.members))   db.members   = d.members
    if (Array.isArray(d.invites))   db.invites   = d.invites
    if (Array.isArray(d.kids))      db.kids      = d.kids
    if (Array.isArray(d.events))    db.events    = d.events
    if (Array.isArray(d.tasks))     db.tasks     = d.tasks
    if (Array.isArray(d.lists))     db.lists     = d.lists
    if (Array.isArray(d.listItems)) db.listItems = d.listItems
    if (Array.isArray(d.mealPlans)) db.mealPlans = d.mealPlans
    if (Array.isArray(d.notes))     db.notes     = d.notes
    if (Array.isArray(d.fixedEntries)) db.fixedEntries = d.fixedEntries
    if (Array.isArray(d.fixedOverrides)) db.fixedOverrides = d.fixedOverrides
    if (Array.isArray(d.budgets))   db.budgets   = d.budgets
    if (Array.isArray(d.expenses))  db.expenses  = d.expenses
    if (Array.isArray(d.quotes))    db.quotes    = d.quotes
    if (Array.isArray(d.monthPlans)) db.monthPlans = d.monthPlans
    if (Array.isArray(d.documents)) db.documents = d.documents
  } catch {
    localStorage.removeItem(STORAGE_KEY)
  }
}

export function persistAll(): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      _v: SCHEMA_VER,
      fechaDeDemo,
      families:  db.families,
      members:   db.members,
      invites:   db.invites,
      kids:      db.kids,
      events:    db.events,
      tasks:     db.tasks,
      lists:     db.lists,
      listItems: db.listItems,
      mealPlans: db.mealPlans,
      notes:     db.notes,
      fixedEntries: db.fixedEntries,
      fixedOverrides: db.fixedOverrides,
      budgets:   db.budgets,
      expenses:  db.expenses,
      quotes:    db.quotes,
      monthPlans: db.monthPlans,
      documents: db.documents,
    }))
  } catch { /* ignore */ }
}
