import { test, expect } from '@playwright/test'
import { cuantoFalta, duracionCorta } from '@/lib/inicio'
import { event } from './fixtures'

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
