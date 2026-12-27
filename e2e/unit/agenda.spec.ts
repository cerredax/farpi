import { test, expect } from '@playwright/test'
import { agruparAusenciasPorPersona, agruparPorPersona, ausenciasDeLaAgenda, conDiaVacio, destinoEnLaAgenda, diasConAgenda, tramoDeAgenda } from '@/lib/agenda'
import { getLocalDateString } from '@/lib/date-utils'
import { event, task } from './fixtures'

// Los rótulos de la agenda son fechas dichas en palabras, y por eso se prueban
// aquí: "Mañana" o "La semana que viene" salen mal por un día de diferencia y
// eso no se ve en una captura.

// Un lunes, para tener la semana entera por delante en los casos normales.
const LUNES = new Date(2026, 7, 24)

test.describe('diasConAgenda', () => {
  test('incluye una cita de la tarde del último día y excluye la del día siguiente', () => {
    const ultima = event({ start_at: new Date(2026, 9, 8, 17).toISOString() })
    const fuera = event({ start_at: new Date(2026, 9, 9).toISOString() })

    const dias = diasConAgenda(LUNES, LUNES, [ultima, fuera], [])

    expect(dias.map(({ day, events }) => [getLocalDateString(day), events])).toEqual([['2026-10-08', [ultima]]])
  })

  test('incluye un plan que ya estaba en curso al empezar el tramo y separa los festivos', () => {
    const enCurso = event({ start_at: '2026-08-23T23:30:00', end_at: '2026-08-24T02:00:00' })
    const festivo = event({ kind: 'festivo', start_at: '2026-08-24T00:00:00', end_at: '2026-08-24T23:59:00' })

    expect(diasConAgenda(LUNES, LUNES, [festivo, enCurso], [])).toEqual([
      { day: LUNES, events: [enCurso], tasks: [] },
    ])
  })

  test('ordena los planes y reúne en hoy las tareas atrasadas', () => {
    const temprano = event({ start_at: '2026-08-24T09:00:00' })
    const tarde = event({ start_at: '2026-08-24T16:00:00' })
    const todoElDia = event({ all_day: true, start_at: '2026-08-24T00:00:00' })
    const atrasada = task({ due_date: '2026-08-21' })
    const manana = task({ due_date: '2026-08-25' })

    const dias = diasConAgenda(LUNES, LUNES, [tarde, temprano, todoElDia], [atrasada, manana, task()])

    expect(dias).toEqual([
      { day: LUNES, events: [todoElDia, temprano, tarde], tasks: [atrasada] },
      { day: new Date(2026, 7, 25), events: [], tasks: [manana] },
    ])
  })
})

test.describe('ausenciasDeLaAgenda', () => {
  const rango = (desde: string, hasta: string, kind: 'vacaciones' | 'descanso' = 'vacaciones') =>
    event({ kind, all_day: true, start_at: `${desde}T00:00:00`, end_at: `${hasta}T23:59:00` })

  // Cada periodo una vez, por larga que sea: no una fila por día.
  test('cada ausencia que pisa el tramo, una vez y por fecha; las de fuera y los planes no', () => {
    const empezada = rango('2026-08-20', '2026-08-26')
    const luego = rango('2026-09-01', '2026-09-01', 'descanso')
    const pasada = rango('2026-08-10', '2026-08-12')
    const lejos = rango('2026-10-20', '2026-10-25')
    const plan = event({ start_at: '2026-08-25T10:00:00' })
    expect(ausenciasDeLaAgenda(LUNES, [luego, pasada, plan, lejos, empezada])).toEqual([empezada, luego])
  })
})

test.describe('tramoDeAgenda', () => {
  test('el día siguiente a hoy es "Mañana", no "Esta semana"', () => {
    expect(tramoDeAgenda(new Date(2026, 7, 25), LUNES, LUNES)).toBe('Mañana')
  })

  test('el resto de la semana del día elegido va en "Esta semana"', () => {
    expect(tramoDeAgenda(new Date(2026, 7, 26), LUNES, LUNES)).toBe('Esta semana')
    // Domingo, último día de la semana que empieza en lunes.
    expect(tramoDeAgenda(new Date(2026, 7, 30), LUNES, LUNES)).toBe('Esta semana')
  })

  test('la semana siguiente tiene su propio rótulo', () => {
    expect(tramoDeAgenda(new Date(2026, 7, 31), LUNES, LUNES)).toBe('La semana que viene')
    expect(tramoDeAgenda(new Date(2026, 8, 6), LUNES, LUNES)).toBe('La semana que viene')
  })

  test('más allá de dos semanas se agrupa por mes', () => {
    expect(tramoDeAgenda(new Date(2026, 8, 7), LUNES, LUNES)).toBe('Septiembre')
    expect(tramoDeAgenda(new Date(2026, 9, 2), LUNES, LUNES)).toBe('Octubre')
  })

  test('el mes lleva año cuando no es el del día elegido', () => {
    const diciembre = new Date(2026, 11, 20)
    expect(tramoDeAgenda(new Date(2027, 0, 15), diciembre, diciembre)).toBe('Enero 2027')
  })

  // "Mañana" es mañana de verdad. Si el tramo se mide desde un día futuro, el
  // día siguiente a ese no es mañana para nadie: es parte de su semana.
  test('mirando un día futuro, el siguiente no se llama "Mañana"', () => {
    const futuro = new Date(2026, 8, 14)
    expect(tramoDeAgenda(new Date(2026, 8, 15), futuro, LUNES)).toBe('Esta semana')
  })

  // Un domingo, mañana ya es de la semana que viene: gana "Mañana" igual, que
  // es lo que se pregunta, y detrás siguen los tramos en orden.
  test('en domingo, mañana sigue siendo "Mañana"', () => {
    const domingo = new Date(2026, 7, 30)
    expect(tramoDeAgenda(new Date(2026, 7, 31), domingo, domingo)).toBe('Mañana')
    expect(tramoDeAgenda(new Date(2026, 8, 1), domingo, domingo)).toBe('La semana que viene')
  })
})

// El día en el que arranca la lista es su propio tramo desde que la agenda es
// continua: sin eso caía dentro de "Esta semana" junto al resto de la semana, y
// lo que estás mirando se leía igual que el sábado.
test.describe('tramoDeAgenda: el día en el que arranca', () => {
  test('si la lista arranca hoy, su tramo es "Hoy"', () => {
    expect(tramoDeAgenda(LUNES, LUNES, LUNES)).toBe('Hoy')
  })

  test('si arranca en otro día, su tramo es su fecha escrita', () => {
    const futuro = new Date(2026, 8, 14)
    expect(tramoDeAgenda(futuro, futuro, LUNES)).toBe('Lunes 14 de septiembre')
  })

  test('el día de arranque gana a "Mañana": mirando mañana, mañana es el titular', () => {
    const manana = new Date(2026, 7, 25)
    expect(tramoDeAgenda(manana, manana, LUNES)).toBe('Martes 25 de agosto')
  })
})

// Agrupar por persona es reparto puro: quién se queda con qué y quién no sale.
// Se prueba aquí porque los fallos son de los que no se ven —una persona sin
// nada que ocupa un rótulo, o una tarea que se cuela en la columna de al lado.

const FAMILIA = { key: 'familia' }
const MARTA = { key: 'm:1' }
const LEO = { key: 'c:9' }

function ev(id: string, de: { member_id?: string; child_id?: string }) {
  return { id, member_id: de.member_id ?? null, child_id: de.child_id ?? null }
}

test.describe('agruparPorPersona', () => {
  const dias = [
    { day: LUNES, events: [ev('a', { member_id: '1' }), ev('b', {})], tasks: [ev('t1', { child_id: '9' })] },
    { day: new Date(2026, 7, 25), events: [ev('c', { child_id: '9' })], tasks: [] },
  ]

  test('cada cosa cae bajo quien la lleva', () => {
    const grupos = agruparPorPersona(dias, [FAMILIA, MARTA, LEO])
    expect(grupos.map(g => g.persona.key)).toEqual(['familia', 'm:1', 'c:9'])
    expect(grupos[0].dias[0].events.map(e => e.id)).toEqual(['b'])
    expect(grupos[1].dias[0].events.map(e => e.id)).toEqual(['a'])
    // Leo tiene una tarea el lunes y un evento el martes: dos días, no uno.
    expect(grupos[2].dias.map(d => d.tasks.length + d.events.length)).toEqual([1, 1])
  })

  test('quien no tiene nada no ocupa un rótulo', () => {
    const grupos = agruparPorPersona(dias, [FAMILIA, MARTA, LEO, { key: 'm:2' }])
    expect(grupos.map(g => g.persona.key)).not.toContain('m:2')
  })

  test('un día sin nada de esa persona no se pinta', () => {
    const [marta] = agruparPorPersona(dias, [MARTA])
    // El martes no es suyo, así que su lista tiene un solo día.
    expect(marta.dias).toHaveLength(1)
    expect(marta.dias[0].day).toBe(LUNES)
  })
})

// El bloque "Vacaciones y descansos" pasó a una fila por persona el 12-09-2026:
// iba por fecha y en un mes con turnos repetía el mismo nombre tres veces.
test.describe('agruparAusenciasPorPersona', () => {
  const ausencias = [
    ev('v1', { member_id: '1' }),
    ev('d1', { child_id: '9' }),
    ev('d2', { member_id: '1' }),
    ev('f1', {}),
  ]

  test('cada ausencia cae bajo quien la tiene, en el orden de la casa', () => {
    const grupos = agruparAusenciasPorPersona(ausencias, [FAMILIA, MARTA, LEO])
    expect(grupos.map(g => g.persona.key)).toEqual(['familia', 'm:1', 'c:9'])
    // Las dos de Marta bajo un solo rótulo, y en el orden en que venían.
    expect(grupos[1].ausencias.map(a => a.id)).toEqual(['v1', 'd2'])
  })

  test('quien no tiene ninguna no ocupa un rótulo', () => {
    const grupos = agruparAusenciasPorPersona(ausencias, [FAMILIA, MARTA, LEO, { key: 'm:2' }])
    expect(grupos.map(g => g.persona.key)).not.toContain('m:2')
  })

  test('sin ausencias no hay grupos', () => {
    expect(agruparAusenciasPorPersona([], [FAMILIA, MARTA])).toEqual([])
  })
})

// Entrar en la agenda con un día elegido: hoy va arriba, un día con algo va a su fila y uno sin nada
// se dice en su sitio. Fuera de lo que pinta la lista, arriba.
test.describe('destinoEnLaAgenda', () => {
  const DOMINGO = new Date(2026, 11, 27, 21, 15)
  const dias = [{ day: new Date(2026, 11, 27) }, { day: new Date(2026, 11, 30) }, { day: new Date(2027, 0, 4) }]

  test('con hoy elegido, arriba aunque hoy tenga cosas', () => {
    expect(destinoEnLaAgenda(new Date(2026, 11, 27, 8), DOMINGO, DOMINGO, dias)).toEqual({ tipo: 'arriba' })
  })

  test('un día con algo va a su fila, y uno sin nada se dice', () => {
    expect(destinoEnLaAgenda(new Date(2026, 11, 30, 18), DOMINGO, DOMINGO, dias)).toEqual({ tipo: 'dia', dia: new Date(2026, 11, 30) })
    expect(destinoEnLaAgenda(new Date(2026, 11, 29), DOMINGO, DOMINGO, dias)).toEqual({ tipo: 'vacio', dia: new Date(2026, 11, 29) })
  })

  test('cruzando el año, el día sigue siendo suyo', () => {
    expect(destinoEnLaAgenda(new Date(2027, 0, 4), DOMINGO, DOMINGO, dias)).toEqual({ tipo: 'dia', dia: new Date(2027, 0, 4) })
    expect(destinoEnLaAgenda(new Date(2027, 0, 2), DOMINGO, DOMINGO, dias)).toEqual({ tipo: 'vacio', dia: new Date(2027, 0, 2) })
  })

  test('antes del ancla de la lista o más allá de sus 45 días, arriba', () => {
    expect(destinoEnLaAgenda(new Date(2026, 11, 20), DOMINGO, DOMINGO, dias)).toEqual({ tipo: 'arriba' })
    // 27 de diciembre + 45 días es el 10 de febrero: el último día de la lista todavía cuenta.
    expect(destinoEnLaAgenda(new Date(2027, 1, 10), DOMINGO, DOMINGO, dias)).toEqual({ tipo: 'vacio', dia: new Date(2027, 1, 10) })
    expect(destinoEnLaAgenda(new Date(2027, 1, 11), DOMINGO, DOMINGO, dias)).toEqual({ tipo: 'arriba' })
  })

  test('mirando otro mes, el día 1 es el primero de la lista y no hoy', () => {
    expect(destinoEnLaAgenda(new Date(2027, 1, 1), new Date(2027, 1, 1), DOMINGO, [])).toEqual({ tipo: 'vacio', dia: new Date(2027, 1, 1) })
  })
})

test.describe('conDiaVacio', () => {
  const lleno = (d: Date) => ({ day: d, events: ['plan'], tasks: [] as string[] })

  test('mete el día vacío en su sitio, al principio, en medio o al final', () => {
    const dias = [lleno(new Date(2026, 11, 28)), lleno(new Date(2026, 11, 30))]
    const fechas = (d: Date) => conDiaVacio(dias, d).map(x => getLocalDateString(x.day))
    expect(fechas(new Date(2026, 11, 27))).toEqual(['2026-12-27', '2026-12-28', '2026-12-30'])
    expect(fechas(new Date(2026, 11, 29, 17))).toEqual(['2026-12-28', '2026-12-29', '2026-12-30'])
    expect(fechas(new Date(2027, 0, 2))).toEqual(['2026-12-28', '2026-12-30', '2027-01-02'])
    expect(conDiaVacio(dias, new Date(2026, 11, 29))[1]).toEqual({ day: new Date(2026, 11, 29), events: [], tasks: [] })
  })

  test('si el día ya tiene fila, la lista no cambia', () => {
    const dias = [lleno(new Date(2026, 11, 28))]
    expect(conDiaVacio(dias, new Date(2026, 11, 28, 9))).toBe(dias)
  })
})
