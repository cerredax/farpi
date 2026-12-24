import { test, expect } from '@playwright/test'
import { listaParaCompartir, listasParaCompartir } from '@/lib/text'

// Lo que llega al chat de quien va al súper. La mitad de las veces esa persona
// no tiene cuenta —el abuelo, el amigo que pasa por allí—, así que este texto es
// toda la información que va a tener.

test('lleva el nombre con su emoji delante y una línea por cosa', () => {
  const texto = listaParaCompartir('Compra', '🛒', [
    { text: 'Café', quantity: 1 },
    { text: 'Leche', quantity: 3 },
  ])
  expect(texto).toBe('🛒 Compra\n- Café\n- Leche ×3')
})

test('la cantidad solo se escribe cuando pasa de una', () => {
  const texto = listaParaCompartir('Compra', '🛒', [{ text: 'Pan', quantity: 1 }])
  expect(texto).not.toContain('×')
})

test('una lista sin emoji propio lleva el de por defecto', () => {
  expect(listaParaCompartir('Farmacia', null, [{ text: 'Ibuprofeno', quantity: 1 }]))
    .toBe('📋 Farmacia\n- Ibuprofeno')
})

test('sin nada pendiente no hay nada que mandar', () => {
  expect(listaParaCompartir('Compra', '🛒', [])).toBe('')
})

// Desde Listas se manda la compra entera, no una lista por chat (24-12-2026).
test('todas las listas van en un mensaje, separadas por una línea en blanco', () => {
  const texto = listasParaCompartir([
    { nombre: 'Compra', emoji: '🛒', pendientes: [{ text: 'Café', quantity: 1 }, { text: 'Leche', quantity: 3 }] },
    { nombre: 'Farmacia', emoji: null, pendientes: [{ text: 'Ibuprofeno', quantity: 1 }] },
  ])
  expect(texto).toBe('🛒 Compra\n- Café\n- Leche ×3\n\n📋 Farmacia\n- Ibuprofeno')
})

test('las listas al día no salen, y si ninguna falta nada no hay nada que mandar', () => {
  const alDia = { nombre: 'Hogar', emoji: '🏠', pendientes: [] }
  expect(listasParaCompartir([alDia, { nombre: 'Compra', emoji: '🛒', pendientes: [{ text: 'Pan', quantity: 1 }] }]))
    .toBe('🛒 Compra\n- Pan')
  expect(listasParaCompartir([alDia])).toBe('')
  expect(listasParaCompartir([])).toBe('')
})
