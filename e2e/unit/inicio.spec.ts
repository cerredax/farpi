import { test, expect } from '@playwright/test'
import { cuantoFalta, diaElegidoDeLaSemana, diasDeLaSemanaDeInicio, duracionCorta, tareasFueraDelDia } from '@/lib/inicio'
import { getLocalDateString } from '@/lib/date-utils'
import { event, task } from './fixtures'

// Lo que Inicio decide con la hora: cuánto falta para el siguiente plan. El reloj va siempre dado, nunca el del ordenador.

const dia = (hora: string) => new Date(`2026-06-17T${hora}:00`)
const plan = (inicio: string, over: Parameters<typeof event>[0] = {}) =>
  event({ start_at: `2026-06-17T${inicio}:00`, ...over })

test.describe('cuantoFalta', () => {
  test('cuenta los minutos que faltan para que empiece', () => {
    expect(cuantoFalta(plan('18:30'), dia('14:30'))).toEqual({ empezado: false, minutos: 240 })
    expect(cuantoFalta(plan('18:30'), dia('18:05'))).toEqual({ empezado: false, minutos: 25 })
  })

  test('redondea hacia arriba: nunca «en 0 min» antes de que empiece', () => {
    const casi = new Date('2026-06-17T18:29:30')
    expect(cuantoFalta(plan('18:30'), casi)).toEqual({ empezado: false, minutos: 1 })
  })

  test('a la hora en punto y pasada ya ha empezado', () => {
    expect(cuantoFalta(plan('18:30'), dia('18:30'))).toEqual({ empezado: true, minutos: 0 })
    expect(cuantoFalta(plan('18:30'), dia('18:50'))).toEqual({ empezado: true, minutos: 0 })
  })
})

test.describe('duracionCorta', () => {
  test('minutos, horas, o las dos', () => {
    expect(duracionCorta(1)).toBe('1 min')
    expect(duracionCorta(25)).toBe('25 min')
    expect(duracionCorta(60)).toBe('1 h')
    expect(duracionCorta(240)).toBe('4 h')
    expect(duracionCorta(90)).toBe('1 h 30 min')
    expect(duracionCorta(61)).toBe('1 h 1 min')
  })
})

// La semana de Inicio y «Lo demás por hacer» leen el mismo día elegido (27-12-2026): lo que el detalle de ese día
// enseña no se repite debajo, se cuenta.
test.describe('la semana de Inicio', () => {
  const ahora = dia('14:00')
  const fecha = (d: Date) => getLocalDateString(d)

  test('son siete días desde hoy', () => {
    const dias = diasDeLaSemanaDeInicio(ahora)
    expect(dias.map(fecha)).toEqual(['2026-06-17', '2026-06-18', '2026-06-19', '2026-06-20', '2026-06-21', '2026-06-22', '2026-06-23'])
  })

  test('sin tocar nada, el elegido es mañana', () => {
    expect(fecha(diaElegidoDeLaSemana(ahora, null))).toBe('2026-06-18')
  })

  test('el día tocado manda mientras esté en la semana', () => {
    expect(fecha(diaElegidoDeLaSemana(ahora, new Date(2026, 5, 20, 9)))).toBe('2026-06-20')
    expect(fecha(diaElegidoDeLaSemana(ahora, new Date(2026, 5, 17)))).toBe('2026-06-17')
  })

  test('si el tocado se sale de la semana (pasó la medianoche), vuelve a mañana', () => {
    expect(fecha(diaElegidoDeLaSemana(ahora, new Date(2026, 5, 16)))).toBe('2026-06-18')
    expect(fecha(diaElegidoDeLaSemana(ahora, new Date(2026, 5, 24)))).toBe('2026-06-18')
  })

  test('lo demás por hacer deja fuera, y cuenta, las del día elegido', () => {
    const tareas = [
      task({ id: 'a', due_date: '2026-06-18' }),
      task({ id: 'b', due_date: '2026-06-20' }),
      task({ id: 'c', due_date: '2026-06-18' }),
      task({ id: 'd', due_date: null }),
    ]
    const { resto, delDia } = tareasFueraDelDia(tareas, new Date(2026, 5, 18))
    expect(resto.map(t => t.id)).toEqual(['b', 'd'])
    expect(delDia).toBe(2)
  })

  test('un día sin tareas no quita nada', () => {
    const tareas = [task({ id: 'a', due_date: '2026-06-18' })]
    expect(tareasFueraDelDia(tareas, new Date(2026, 5, 22))).toEqual({ resto: tareas, delDia: 0 })
  })
})
