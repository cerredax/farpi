import { expect, test } from '@playwright/test'
import { parseLocalDate } from '@/lib/date-utils'
import { plantillaDemo } from '@/lib/store/db'
import { crearDemo } from '@/lib/store/demo'

for (const hoy of ['2026-12-27', '2027-01-01', '2028-02-29', '2027-03-28']) {
  test(`la demo del ${hoy} tiene agenda, menú y gastos del mes`, () => {
    const demo = crearDemo(parseLocalDate(hoy))
    expect(demo.events.filter(e => e.start_at.startsWith(hoy)).map(e => e.start_at.slice(11, 16)))
      .toEqual(['10:30', '18:30'])
    expect(demo.tasks.filter(t => t.due_date === hoy).map(t => t.recurrence)).toEqual(['daily'])
    expect(demo.tasks.some(t => !t.completed && t.due_date && t.due_date < hoy)).toBe(false)
    expect(demo.mealPlans.filter(c => c.date === hoy).map(c => c.slot))
      .toEqual(['breakfast', 'lunch', 'dinner', 'school'])
    expect(demo.families[0].weather_city).toBe('Madrid')
    expect(demo.listItems.filter(i => !i.completed)).toHaveLength(13)
    expect(demo.lists).toHaveLength(6)

    const mes = hoy.slice(0, 7)
    expect(demo.expenses.some(a => a.kind === 'gasto' && a.date.startsWith(mes))).toBe(true)
    expect(demo.expenses.every(a => a.date <= hoy)).toBe(true)
    expect(demo.monthPlans.every(p => p.month < mes && p.lines.every(l => l.month === p.month))).toBe(true)
    expect(demo.documents.every(d => !d.expires_on || d.expires_on > hoy)).toBe(true)
  })
}

test('el cambio de año mantiene el historial, el vencimiento y la plantilla de capturas', () => {
  const demo = crearDemo(parseLocalDate('2027-01-01'))
  expect(demo.monthPlans.map(p => p.month)).toEqual(['2026-10', '2026-11'])
  expect(demo.documents.find(d => d.id === 'd5')?.expires_on).toBe('2027-01-15')
  expect(plantillaDemo.events.find(e => e.id === 'e04')?.start_at).toBe('2026-06-17T10:30:00')
  expect(plantillaDemo.families[0].weather_city).toBeNull()
})
