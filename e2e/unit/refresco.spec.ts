import { test, expect } from '@playwright/test'
import { porcionesDeLaPantalla } from '@/lib/refresco'

// Finanzas, Documentos y Ajustes se refrescan solos solo mientras se está en su
// pantalla: en las demás no se gastan consultas en lo que casi nadie toca.

test.describe('porcionesDeLaPantalla', () => {
  test('Finanzas pide gastos, fijos, partidas y presupuestos', () => {
    expect(porcionesDeLaPantalla('/finances')).toEqual(
      ['expenses', 'fixedEntries', 'fixedOverrides', 'budgets', 'quotes', 'monthPlans'],
    )
  })

  test('Documentos pide solo los documentos', () => {
    expect(porcionesDeLaPantalla('/docs')).toEqual(['documents'])
  })

  test('Ajustes pide la familia, los miembros, las invitaciones y los hijos', () => {
    expect(porcionesDeLaPantalla('/settings')).toEqual(['family', 'members', 'invites', 'kids'])
  })

  test('una subruta cuenta como su pantalla', () => {
    expect(porcionesDeLaPantalla('/finances/algo')).toEqual(porcionesDeLaPantalla('/finances'))
  })

  test('no confunde una ruta que solo empieza igual', () => {
    expect(porcionesDeLaPantalla('/financesotra')).toEqual([])
  })

  test('el resto de pantallas no piden nada extra', () => {
    for (const ruta of ['/home', '/calendar', '/tasks', '/lists', '/meals', '/notes', '/birthdays', '/']) {
      expect(porcionesDeLaPantalla(ruta), ruta).toEqual([])
    }
  })
})
