import { test, expect } from '@playwright/test'
import { cuantoFalta, diaElegidoDeLaSemana, diasDeLaSemanaDeInicio, duracionCorta, esRecargaDe, tareasFueraDelDia } from '@/lib/inicio'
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

  test('sin tocar nada, el elegido es hoy', () => {
    expect(fecha(diaElegidoDeLaSemana(ahora, null))).toBe('2026-06-17')
  })

  test('el día tocado manda mientras esté en la semana', () => {
    expect(fecha(diaElegidoDeLaSemana(ahora, new Date(2026, 5, 20, 9)))).toBe('2026-06-20')
    expect(fecha(diaElegidoDeLaSemana(ahora, new Date(2026, 5, 18)))).toBe('2026-06-18')
  })

  test('si el tocado se sale de la semana (pasó la medianoche), vuelve a hoy', () => {
    expect(fecha(diaElegidoDeLaSemana(ahora, new Date(2026, 5, 16)))).toBe('2026-06-17')
    expect(fecha(diaElegidoDeLaSemana(ahora, new Date(2026, 5, 24)))).toBe('2026-06-17')
  })

  // 28-12-2026: salía elegido el domingo 3 de enero siendo lunes 28. No era la cuenta, sino el día tocado
  // que se guarda en la pestaña (`sessionStorage`, ver `HomeView`): sin nada tocado es hoy, también con el año cambiando.
  test('al cruzar el año: siete días del 28 de diciembre al 3 de enero, y sin tocar nada el elegido es hoy', () => {
    const lunes28 = new Date(2026, 11, 28, 9, 30)
    expect(diasDeLaSemanaDeInicio(lunes28).map(fecha)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
    expect(fecha(diaElegidoDeLaSemana(lunes28, null))).toBe('2026-12-28')
    // El domingo 3 guardado sigue dentro de la ventana, y por eso manda.
    expect(fecha(diaElegidoDeLaSemana(lunes28, new Date(2027, 0, 3)))).toBe('2027-01-03')
    // El 4 ya no cabe: vuelve a hoy.
    expect(fecha(diaElegidoDeLaSemana(lunes28, new Date(2027, 0, 4)))).toBe('2026-12-28')
  })

  // 28-12-2026: recargar Inicio vuelve a hoy; volver a Inicio después de recargar otra pantalla, no.
  test('solo es recargar Inicio si el documento se recargó y era Inicio', () => {
    const recarga = (url: string) => ({ type: 'reload', name: url })
    expect(esRecargaDe(recarga('https://farpi.app/home'), '/home')).toBe(true)
    // Con consulta o ancla sigue siendo Inicio.
    expect(esRecargaDe(recarga('https://farpi.app/home?x=1#semana-de-inicio'), '/home')).toBe(true)
    // Se recargó el calendario y luego se fue a Inicio por la barra: la entrada sigue diciendo «reload».
    expect(esRecargaDe(recarga('https://farpi.app/calendar?dia=2026-06-20'), '/home')).toBe(false)
    // Entrar sin recargar, ir hacia atrás o no tener entrada (navegador viejo) no es recargar.
    expect(esRecargaDe({ type: 'navigate', name: 'https://farpi.app/home' }, '/home')).toBe(false)
    expect(esRecargaDe({ type: 'back_forward', name: 'https://farpi.app/home' }, '/home')).toBe(false)
    expect(esRecargaDe(undefined, '/home')).toBe(false)
    expect(esRecargaDe(recarga('no es una url'), '/home')).toBe(false)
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
