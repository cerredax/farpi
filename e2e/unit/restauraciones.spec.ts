import { test, expect } from '@playwright/test'
import { crearRestauraciones } from '@/lib/restauraciones'
import type { Repos } from '@/lib/repos/types'
import type { Expense, MealPlan } from '@/types'

// Las acciones del «Deshacer» se prueban con unos repos falsos que apuntan qué se
// les pide: lo que importa es qué se crea y, sobre todo, qué **no** se pisa.

const base = { family_id: 'f1', created_by: 'u1', created_at: '2026-10-01T10:00:00Z', updated_at: '2026-10-01T10:00:00Z' }

function comida(over: Partial<MealPlan> = {}): MealPlan {
  return { ...base, id: 'm1', date: '2026-10-12', slot: 'lunch', name: 'Lentejas', second_course: null, dessert: null, notes: null, ...over }
}

/** Ejecuta la acción tal cual, como haría `runMutation` si la escritura sale bien, y deja pasar el error si no. */
const runMutation = async (accion: () => Promise<unknown>) => { await accion(); return true }

test.describe('comidaEliminada', () => {
  test('vuelve a crear la comida si su hueco sigue libre', async () => {
    const creadas: unknown[] = []
    const repos = { meals: { getMeals: async () => [], createMeal: async (_f: string, d: unknown) => { creadas.push(d) } } } as unknown as Repos
    await crearRestauraciones(repos, 'f1', runMutation).comidaEliminada(comida())
    expect(creadas).toEqual([{ date: '2026-10-12', slot: 'lunch', name: 'Lentejas', second_course: '', dessert: '', notes: '' }])
  })

  test('si otra persona ya ha apuntado ese hueco, no lo pisa y lo dice', async () => {
    const creadas: unknown[] = []
    const repos = {
      meals: { getMeals: async () => [comida({ id: 'otra', name: 'Merluza' })], createMeal: async (_f: string, d: unknown) => { creadas.push(d) } },
    } as unknown as Repos
    await expect(crearRestauraciones(repos, 'f1', runMutation).comidaEliminada(comida())).rejects.toThrow(/ya tiene otra comida/)
    expect(creadas).toEqual([])
  })

  test('otra franja del mismo día no estorba', async () => {
    const creadas: unknown[] = []
    const repos = {
      meals: { getMeals: async () => [comida({ id: 'cena', slot: 'dinner' })], createMeal: async (_f: string, d: unknown) => { creadas.push(d) } },
    } as unknown as Repos
    await crearRestauraciones(repos, 'f1', runMutation).comidaEliminada(comida())
    expect(creadas).toHaveLength(1)
  })
})

test.describe('apunteEliminado', () => {
  test('vuelve con la huella del banco que tenía', async () => {
    const creados: unknown[] = []
    const repos = { expenses: { createExpense: async (_f: string, d: unknown) => { creados.push(d) } } } as unknown as Repos
    const apunte: Expense = {
      ...base, id: 'e1', budget_id: null, child_id: null, member_id: null, kind: 'gasto',
      amount_cents: 500, date: '2026-10-12', description: null, import_ref: 'huella-1',
    }
    await crearRestauraciones(repos, 'f1', runMutation).apunteEliminado(apunte)
    expect(creados).toEqual([{
      kind: 'gasto', amount: '5', date: '2026-10-12', description: '', budget_id: null, child_id: null, member_id: null,
      import_ref: 'huella-1',
    }])
  })
})
