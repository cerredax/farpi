import { test, expect } from '@playwright/test'
import { es } from 'date-fns/locale'
import { pideConfirmarAlMarcar, queHizoMarcar, textoAlMarcar } from '@/lib/marcar-tarea'
import { db } from '@/lib/store/db'
import { toggleTask } from '@/lib/store/tasks'
import { diccionario } from '@/lib/i18n'
import { task } from './fixtures'

// Marcar una tarea: el mismo criterio para preguntar en todas las pantallas, y un
// aviso que cuenta lo que ha pasado de verdad.

const HOY = '2026-06-17'

test.describe('pideConfirmarAlMarcar', () => {
  test('pregunta a la de mañana y a la atrasada, no a la de hoy ni a la sin fecha', () => {
    expect(pideConfirmarAlMarcar(task({ due_date: '2026-06-18' }), HOY)).toBe(true)
    expect(pideConfirmarAlMarcar(task({ due_date: '2026-06-10' }), HOY)).toBe(true)
    expect(pideConfirmarAlMarcar(task({ due_date: HOY }), HOY)).toBe(false)
    expect(pideConfirmarAlMarcar(task({ due_date: null }), HOY)).toBe(false)
  })

  test('desmarcar no pregunta nunca', () => {
    expect(pideConfirmarAlMarcar(task({ due_date: '2026-06-18', completed: true }), HOY)).toBe(false)
  })
})

test.describe('queHizoMarcar', () => {
  test('una de una vez se cierra o se reabre', () => {
    expect(queHizoMarcar(task(), { completed: true, due_date: HOY })).toEqual({ tipo: 'hecha' })
    expect(queHizoMarcar(task({ completed: true }), { completed: false, due_date: HOY })).toEqual({ tipo: 'pendiente' })
  })

  test('una que se repite se va a la fecha que devolvió el repositorio', () => {
    expect(queHizoMarcar(task({ recurrence: 'daily' }), { completed: false, due_date: '2026-06-18' }))
      .toEqual({ tipo: 'siguiente', fecha: '2026-06-18' })
  })

  test('la última de una serie con final se cierra', () => {
    expect(queHizoMarcar(task({ recurrence: 'weekly' }), { completed: true, due_date: HOY })).toEqual({ tipo: 'ultima' })
  })
})

test.describe('textoAlMarcar', () => {
  const m = diccionario('es').comun.store
  const textos = { hecho: m.hecho, ...m.alMarcar }

  test('«mañana» si la próxima es mañana, y el día y el mes si no', () => {
    expect(textoAlMarcar({ tipo: 'siguiente', fecha: '2026-06-18' }, HOY, textos, es)).toBe('Hecha hoy · Próxima vez, mañana')
    expect(textoAlMarcar({ tipo: 'siguiente', fecha: '2026-06-27' }, HOY, textos, es)).toBe('Hecha hoy · Próxima vez, 27 jun')
  })

  test('cruza de mes sin equivocarse de mañana', () => {
    expect(textoAlMarcar({ tipo: 'siguiente', fecha: '2026-07-01' }, '2026-06-30', textos, es)).toBe('Hecha hoy · Próxima vez, mañana')
  })

  test('los otros tres casos', () => {
    expect(textoAlMarcar({ tipo: 'hecha' }, HOY, textos, es)).toBe('Hecho')
    expect(textoAlMarcar({ tipo: 'pendiente' }, HOY, textos, es)).toBe('Otra vez pendiente')
    expect(textoAlMarcar({ tipo: 'ultima' }, HOY, textos, es)).toBe('Hecha · Era la última de la serie')
  })

  test('en inglés también', () => {
    const en = diccionario('en').comun.store
    expect(textoAlMarcar({ tipo: 'siguiente', fecha: '2026-06-18' }, HOY, { hecho: en.hecho, ...en.alMarcar })).toBe('Done today · Next time, tomorrow')
  })
})

// El mock devuelve lo que ha escrito: es de donde sale la fecha del aviso.
test.describe('toggleTask del mock', () => {
  test('devuelve la fecha siguiente de una diaria y el cierre de una suelta', () => {
    const guardadas = db.tasks
    try {
      db.tasks = [
        task({ id: 'diaria', recurrence: 'daily', due_date: '2026-06-17' }),
        task({ id: 'suelta', due_date: '2026-06-17' }),
        task({ id: 'ultima', recurrence: 'weekly', due_date: '2026-06-17', recurrence_end: '2026-06-20' }),
      ]
      expect(toggleTask('diaria')).toEqual({ completed: false, due_date: '2026-06-18' })
      expect(toggleTask('suelta')).toEqual({ completed: true, due_date: '2026-06-17' })
      expect(toggleTask('ultima')).toEqual({ completed: true, due_date: '2026-06-17' })
    } finally {
      db.tasks = guardadas
    }
  })
})
