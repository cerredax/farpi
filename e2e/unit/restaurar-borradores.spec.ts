import { test, expect } from '@playwright/test'
import { borradorDeApunte } from '@/lib/budgets'
import { borradorDeComida } from '@/lib/meals'
import { borradorDePedido } from '@/lib/quotes'
import type { Expense, MealPlan, Quote } from '@/types'

// El «Deshacer» de una comida, un apunte o un presupuesto pedido eliminados lo vuelve
// a crear desde estos borradores, y los formularios de edición los abren con los
// mismos: lo que se guardó tiene que volver entero.

const base = { family_id: 'f1', created_by: 'u1', created_at: '2026-10-01T10:00:00Z', updated_at: '2026-10-01T10:00:00Z' }

test.describe('borradorDeComida', () => {
  test('conserva franja, platos y notas, y los vacíos van como cadena vacía', () => {
    const comida: MealPlan = { ...base, id: 'm1', date: '2026-10-12', slot: 'school', name: 'Lentejas', second_course: 'Filete', dessert: null, notes: null }
    expect(borradorDeComida(comida)).toEqual({
      date: '2026-10-12', slot: 'school', name: 'Lentejas', second_course: 'Filete', dessert: '', notes: '',
    })
  })
})

test.describe('borradorDeApunte', () => {
  const apunte: Expense = {
    ...base, id: 'e1', budget_id: 'b1', child_id: null, member_id: 'm1', kind: 'gasto',
    amount_cents: 1234, date: '2026-10-12', description: 'Gasolina', import_ref: 'abc123',
  }

  test('pasa los céntimos a lo que se teclea y conserva partida y persona', () => {
    expect(borradorDeApunte(apunte)).toEqual({
      kind: 'gasto', amount: '12,34', date: '2026-10-12', description: 'Gasolina',
      budget_id: 'b1', child_id: null, member_id: 'm1',
    })
  })

  test('no lleva la huella del banco: la añade quien lo vuelve a crear', () => {
    expect(borradorDeApunte(apunte)).not.toHaveProperty('import_ref')
  })

  test('un apunte sin concepto vuelve con cadena vacía', () => {
    expect(borradorDeApunte({ ...apunte, description: null }).description).toBe('')
  })
})

test.describe('borradorDePedido', () => {
  test('conserva proveedor, importe, estado y vigencia', () => {
    const pedido: Quote = {
      ...base, id: 'q1', title: 'Caldera', provider: 'Fontanería López', amount_cents: 85000,
      status: 'aceptado', valid_until: '2026-11-30', notes: null,
    }
    expect(borradorDePedido(pedido)).toEqual({
      title: 'Caldera', provider: 'Fontanería López', amount: '850', status: 'aceptado',
      valid_until: '2026-11-30', notes: '',
    })
  })
})
