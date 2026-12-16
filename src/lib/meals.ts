import type { MealDraft, MealPlan } from '@/types'

/** El borrador que reconstruye una comida guardada: sirve para editarla y para volver a crearla. */
export function borradorDeComida(meal: MealPlan): MealDraft {
  return {
    date: meal.date,
    slot: meal.slot,
    name: meal.name,
    second_course: meal.second_course ?? '',
    dessert: meal.dessert ?? '',
    notes: meal.notes ?? '',
  }
}
