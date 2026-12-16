import type { Porcion } from './store-context'

/**
 * Finanzas, Documentos y Ajustes se tocan de tarde en tarde, así que solo se vuelven
 * a pedir **mientras se está en su pantalla**: es cuando un dato viejo estorba (dos
 * adultos apuntando gastos a la vez) y no se gastan consultas en las demás.
 */
export const PORCIONES_DE_LA_PANTALLA: [ruta: string, porciones: Porcion[]][] = [
  ['/finances', ['expenses', 'fixedEntries', 'fixedOverrides', 'budgets', 'quotes', 'monthPlans']],
  ['/docs', ['documents']],
  ['/settings', ['family', 'members', 'invites', 'kids']],
]

/** Las porciones extra de la pantalla en la que se está, si tiene alguna. */
export function porcionesDeLaPantalla(ruta: string): Porcion[] {
  return PORCIONES_DE_LA_PANTALLA.find(([prefijo]) => ruta === prefijo || ruta.startsWith(prefijo + '/'))?.[1] ?? []
}
