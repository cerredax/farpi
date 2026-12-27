import { MEAL_SLOTS, MEAL_SLOTS_CON_PLATOS } from './constants'
import { getLocalDateString, parseLocalDate } from './date-utils'
import type { MealPlan, MealSlot } from '@/types'

/**
 * Qué franjas de comida se ven.
 *
 * La familia elige en Ajustes cuáles quiere ver (migración 019). Ocultar una no
 * borra nada: lo apuntado en ella sigue en la base y vuelve a salir si se
 * reactiva. Aquí vive todo lo que hay que saber de esa lista para que las
 * pantallas no lo repitan cada una a su manera.
 */

/** Todas, en el orden del día, que es el de `MEAL_SLOTS`. */
export const ALL_MEAL_SLOTS: MealSlot[] = MEAL_SLOTS.map(slot => slot.key)

/**
 * Con las que empieza una familia, y a las que se vuelve cuando la lista
 * guardada no sirve. No son todas: el comedor entra apagado.
 *
 * Una casa donde nadie come fuera no tiene comedor ningún día, y encenderlo por
 * defecto le pondría una fila vacía que la app le pide llenar siete veces por
 * semana —el mismo estropicio que arregló la 019 con la merienda—. Quien lo
 * necesita lo enciende una vez en Ajustes y vale para toda la familia.
 */
export const DEFAULT_MEAL_SLOTS: MealSlot[] = MEAL_SLOTS
  .filter(slot => slot.key !== 'school')
  .map(slot => slot.key)

const ORDEN = new Map(MEAL_SLOTS.map((slot, i) => [slot.key, i]))

function esFranja(value: unknown): value is MealSlot {
  return typeof value === 'string' && ORDEN.has(value as MealSlot)
}

/**
 * Deja la lista en su forma canónica: solo franjas válidas, sin repetidos y en
 * el orden del día. Si no queda ninguna, devuelve las de siempre.
 *
 * Lo de «si no queda ninguna» no es defensa por defender, son tres casos reales:
 * una familia creada antes de la 019 (la columna no existe y llega `undefined`),
 * un `localStorage` del modo demo guardado con el esquema anterior, y el propio
 * intento de dejarlo todo apagado. Con cero franjas la pantalla de comidas se
 * queda sin filas y sin manera de volver, así que el caso vacío significa
 * `DEFAULT_MEAL_SLOTS`, nunca «ninguna».
 */
export function normalizeMealSlots(value: unknown): MealSlot[] {
  if (!Array.isArray(value)) return [...DEFAULT_MEAL_SLOTS]
  const limpias = [...new Set(value.filter(esFranja))]
  if (limpias.length === 0) return [...DEFAULT_MEAL_SLOTS]
  return limpias.sort((a, b) => ORDEN.get(a)! - ORDEN.get(b)!)
}

/**
 * Enciende o apaga una franja. Devuelve la lista tal cual si el cambio dejaría
 * la familia sin ninguna: la regla es la misma que la del último admin —siempre
 * queda al menos una— y se comprueba aquí, en la UI y en el `check` de la 019.
 */
export function toggleMealSlot(slots: MealSlot[], slot: MealSlot): MealSlot[] {
  const actuales = normalizeMealSlots(slots)
  if (!actuales.includes(slot)) return normalizeMealSlots([...actuales, slot])
  if (actuales.length === 1) return actuales
  return actuales.filter(s => s !== slot)
}

/** Si se puede apagar esa franja, o es la única que queda encendida. */
export function canHideMealSlot(slots: MealSlot[], slot: MealSlot): boolean {
  const actuales = normalizeMealSlots(slots)
  return actuales.includes(slot) && actuales.length > 1
}

/**
 * Las franjas visibles con su etiqueta y su emoji, listas para pintar filas.
 * Las pantallas de comidas recorren esto en vez de `MEAL_SLOTS`.
 */
export function visibleMealSlots(slots: MealSlot[]): typeof MEAL_SLOTS {
  const visibles = new Set(normalizeMealSlots(slots))
  return MEAL_SLOTS.filter(slot => visibles.has(slot.key))
}

/**
 * Las franjas que enseña el formulario. Son las visibles, más la de la comida
 * que se está editando: una comida guardada en una franja que luego se ocultó
 * tiene que poder abrirse y guardarse, o queda inaccesible.
 */
export function editableMealSlots(slots: MealSlot[], editing?: MealSlot): typeof MEAL_SLOTS {
  const visibles = new Set(normalizeMealSlots(slots))
  if (editing) visibles.add(editing)
  return MEAL_SLOTS.filter(slot => visibles.has(slot.key))
}

/** Quita las comidas de las franjas ocultas. No borra nada: solo no las pinta. */
export function filterMealsBySlots(meals: MealPlan[], slots: MealSlot[]): MealPlan[] {
  const visibles = new Set(normalizeMealSlots(slots))
  return meals.filter(meal => visibles.has(meal.slot))
}

/**
 * Si esa franja se apunta por platos. Lo consulta el formulario para decidir si
 * enseña «Segundo plato» y «Postre», y las pantallas para saber si hay más de
 * una línea que pintar.
 */
export function mealSlotHasCourses(slot: MealSlot): boolean {
  return MEAL_SLOTS_CON_PLATOS.includes(slot)
}

/**
 * Los platos de una comida, en orden y sin huecos: uno solo en un desayuno,
 * hasta tres en el comedor. Las pantallas los pintan desde aquí en vez de
 * mirar campo a campo, que es como se olvida uno.
 */
export function mealCourses(meal: Pick<MealPlan, 'name' | 'second_course' | 'dessert'>): string[] {
  return [meal.name, meal.second_course, meal.dessert]
    .map(plato => plato?.trim() ?? '')
    .filter(plato => plato.length > 0)
}

/**
 * Lo que **se pierde** al copiar un menú (27-12-2026): copiar sustituye el día entero de destino
 * (`copyMealDay` borra lo que hubiera), y el formulario solo decía «si ese día ya tenía menú, se
 * sustituirá», sin decir si lo tenía. Devuelve los días del tramo —sin el de origen, que la copia
 * se salta— y, de esos, los que ya tienen algo, con las franjas que se van, en orden de franja.
 * Fechas en yyyy-MM-dd.
 */
export function loQueSustituyeLaCopia(
  comidas: MealPlan[],
  origen: string,
  destino: string,
  hasta?: string,
): { dias: number; ocupados: { fecha: string; franjas: MealSlot[] }[] } {
  const fin = hasta && hasta >= destino ? hasta : destino
  const orden = new Map(MEAL_SLOTS.map(s => [s.key, s.order]))
  let dias = 0
  const ocupados: { fecha: string; franjas: MealSlot[] }[] = []
  for (let fecha = destino; fecha <= fin; fecha = diaSiguiente(fecha)) {
    if (fecha === origen) continue
    dias++
    const franjas = [...new Set(comidas.filter(c => c.date === fecha).map(c => c.slot))]
      .sort((a, b) => (orden.get(a) ?? 0) - (orden.get(b) ?? 0))
    if (franjas.length > 0) ocupados.push({ fecha, franjas })
  }
  return { dias, ocupados }
}

function diaSiguiente(fecha: string): string {
  const siguiente = parseLocalDate(fecha)
  siguiente.setDate(siguiente.getDate() + 1)
  return getLocalDateString(siguiente)
}
