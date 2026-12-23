import { test, expect } from '@playwright/test'
import { cuantoFalta, duracionCorta, mananaVaPrimero } from '@/lib/inicio'
import { event } from './fixtures'

// Lo que Inicio decide con la hora: cuándo sube «Mañana» y cuánto falta para el
// siguiente plan. El reloj va siempre dado, nunca el del ordenador.

const dia = (hora: string) => new Date(`2026-06-17T${hora}:00`)
const plan = (inicio: string, over: Parameters<typeof event>[0] = {}) =>
  event({ start_at: `2026-06-17T${inicio}:00`, ...over })

test.describe('mananaVaPrimero', () => {
  test('de noche sube, haya o no planes pendientes', () => {
    expect(mananaVaPrimero(dia('20:00'), [])).toBe(true)
    expect(mananaVaPrimero(dia('23:30'), [plan('23:45')])).toBe(true)
  })

  test('el corte es el de las 20:00, el mismo en que el saludo dice «Buenas noches»', () => {
    expect(mananaVaPrimero(dia('19:59'), [plan('21:00')])).toBe(false)
    expect(mananaVaPrimero(dia('20:00'), [plan('21:00')])).toBe(true)
  })

  test('por la mañana no sube, ni en un día sin planes', () => {
    expect(mananaVaPrimero(dia('09:00'), [])).toBe(false)
    expect(mananaVaPrimero(dia('09:00'), [plan('08:00', { end_at: '2026-06-17T08:30:00' })])).toBe(false)
  })

  test('desde las 18:00 sube si ya no queda ningún plan con hora', () => {
    const hecho = plan('10:00', { end_at: '2026-06-17T11:00:00' })
    expect(mananaVaPrimero(dia('17:59'), [hecho])).toBe(false)
    expect(mananaVaPrimero(dia('18:00'), [hecho])).toBe(true)
    // Y un día sin ningún plan tampoco lo retiene a esa hora.
    expect(mananaVaPrimero(dia('18:00'), [])).toBe(true)
  })

  test('desde las 18:00 no sube mientras quede un plan', () => {
    expect(mananaVaPrimero(dia('18:30'), [plan('19:00')])).toBe(false)
    // Uno en curso tampoco ha terminado.
    expect(mananaVaPrimero(dia('18:30'), [plan('18:00', { end_at: '2026-06-17T19:00:00' })])).toBe(false)
  })

  test('un plan de todo el día no retiene el cambio: no tiene hora y no se acaba', () => {
    const todoElDia = plan('00:00', { all_day: true })
    expect(mananaVaPrimero(dia('18:30'), [todoElDia])).toBe(true)
  })
})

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
