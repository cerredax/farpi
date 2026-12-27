import { test, expect } from '@playwright/test'
import {
  agrupaApuntesPorDia, agrupaApuntesPorMes, ajusteDelMes, apuntesDelMes, buscaApuntes,
  conceptosRepetidos, conVariacion, cuentaDelMes, cuentasDelAño, debeCerrarseElMesPasado,
  descripcionesFrecuentes, diasDelMes, fraseDelSaldo,
  existiaEnElMes, fijosDe, gastoAcumulado, mediaQueQueda, mesCorto,
  mesDe, mesesNavegables, mesVecino, partidasPorUso, partidasQueSePasan, plantillaDelMes,
  repartoAcumulado, repartoDeLoQueEntra, repartoDelMes, repartoPorPartida, resumenPartidas,
  ritmoHabitual, serieDeMeses, sumaDeFijos,
} from '@/lib/budgets'
import type { TrozoDelReparto } from '@/lib/budgets'
import type {
  Budget, Child, Expense, FamilyMember, FixedEntry, FixedEntryOverride, MonthPlan,
  MonthPlanLine,
} from '@/types'

// Lo que la pantalla de Finanzas calcula y no está guardado en ninguna fila.

function budget(over: Partial<Budget> = {}): Budget {
  return {
    id: 'b1',
    family_id: 'f1',
    name: 'Compra',
    emoji: '🛒',
    monthly_limit_cents: 30000,
    sort_order: 0,
    created_by: 'u1',
    created_at: '2026-08-01T10:00:00',
    updated_at: '2026-08-01T10:00:00',
    ...over,
  }
}

function gasto(over: Partial<Expense> = {}): Expense {
  return {
    id: 'g1',
    family_id: 'f1',
    budget_id: 'b1',
    child_id: null,
    member_id: null,
    kind: 'gasto',
    amount_cents: 1000,
    date: '2026-08-15',
    description: null,
    import_ref: null,
    created_by: 'u1',
    created_at: '2026-08-15T10:00:00',
    updated_at: '2026-08-15T10:00:00',
    ...over,
  }
}

/** Un apunte de entrada. Nunca cuelga de una partida, así que nace sin ella. */
function ingreso(over: Partial<Expense> = {}): Expense {
  return gasto({ id: 'i1', kind: 'ingreso', budget_id: null, ...over })
}

function fijo(over: Partial<FixedEntry> = {}): FixedEntry {
  return {
    id: 'fx1',
    family_id: 'f1',
    kind: 'gasto',
    name: 'Alquiler',
    emoji: '🏠',
    amount_cents: 78000,
    child_id: null,
    member_id: null,
    sort_order: 0,
    created_by: 'u1',
    created_at: '2026-08-01T10:00:00',
    updated_at: '2026-08-01T10:00:00',
    ...over,
  }
}

function linea(over: Partial<MonthPlanLine> = {}): MonthPlanLine {
  return {
    id: 'mp1',
    family_id: 'f1',
    month: '2026-07',
    line: 'gasto',
    budget_id: null,
    name: 'Alquiler',
    emoji: '🏠',
    amount_cents: 76000,
    child_id: null,
    member_id: null,
    sort_order: 0,
    created_at: '2026-08-01T05:00:00',
    ...over,
  }
}

function plan(month: string, lines: MonthPlanLine[]): MonthPlan {
  return { family_id: 'f1', month, closed_at: `${month}-28T05:00:00`, lines }
}

/**
 * La plantilla resuelta de un mes en curso. Es lo que esperaban los tests de
 * partidas y de la cuenta antes de que los meses tuvieran historia: como mes
 * actual se pasa `'2026-08'`, así que agosto sale espejo de lo que se le dé.
 */
function espejo(fixed: FixedEntry[] = [], budgets: Budget[] = []) {
  return plantillaDelMes('2026-08', '2026-08', fixed, [], budgets, [])
}

const MIEMBROS: FamilyMember[] = [
  { id: 'm1', family_id: 'f1', user_id: 'u1', display_name: 'Omar',  avatar_url: null, color: '#A8503A', role: 'admin',  created_at: '2026-06-01T00:00:00' },
  { id: 'm2', family_id: 'f1', user_id: 'u2', display_name: 'Sofía', avatar_url: null, color: '#4A6C8C', role: 'member', created_at: '2026-06-01T00:00:00' },
]
const HIJOS: Child[] = []

test.describe('el mes', () => {
  test('mesDe corta la cadena, sin pasar por Date', () => {
    expect(mesDe('2026-08-31')).toBe('2026-08')
    // El caso que rompería con `new Date()`: el último día del mes a última
    // hora, que en UTC ya sería el mes siguiente.
    expect(mesDe('2026-12-31')).toBe('2026-12')
  })

  test('mesVecino cruza el año en los dos sentidos', () => {
    expect(mesVecino('2026-08', 1)).toBe('2026-09')
    expect(mesVecino('2026-12', 1)).toBe('2027-01')
    expect(mesVecino('2026-01', -1)).toBe('2025-12')
  })

  test('mesCorto son tres letras, y las mismas todo el año', () => {
    expect(mesCorto('2026-06')).toBe('jun')
    expect(mesCorto('2026-09')).toBe('sep')
    // Los doce miden lo mismo, que es lo que deja alinear la tira de meses y las
    // etiquetas del gráfico sin medir cada una.
    const todos = Array.from({ length: 12 }, (_, i) => mesCorto(`2026-${String(i + 1).padStart(2, '0')}`))
    expect(new Set(todos.map(m => m.length))).toEqual(new Set([3]))
    expect(todos.some(m => m.includes('.'))).toBe(false)
  })
})

// La tira que sustituyó a las dos flechas (04-09-2026). Lo que hay que fijar es
// dónde empieza y dónde acaba, porque una lista finita no puede dejar fuera un mes
// que tenga algo dentro.
test.describe('los meses que se pueden elegir', () => {
  test('sin nada guardado, el mes de hoy y los tres siguientes', () => {
    expect(mesesNavegables('2026-09', [], [])).toEqual([
      '2026-09', '2026-10', '2026-11', '2026-12',
    ])
  })

  test('se estira hacia atrás hasta el mes más viejo con algo', () => {
    const meses = mesesNavegables(
      '2026-09',
      [plan('2026-07', [])],
      [gasto({ date: '2026-05-14' })],
    )
    expect(meses[0]).toBe('2026-05')
    expect(meses).toContain('2026-07')
    // Y no se inventa nada por detrás de ahí.
    expect(meses).not.toContain('2026-04')
  })

  test('y hacia delante más allá de los tres, si hay un apunte más lejos', () => {
    const meses = mesesNavegables('2026-09', [], [gasto({ date: '2027-03-01' })])
    expect(meses[meses.length - 1]).toBe('2027-03')
    // El salto de año no deja huecos: de septiembre a marzo son siete meses.
    expect(meses).toEqual([
      '2026-09', '2026-10', '2026-11', '2026-12',
      '2027-01', '2027-02', '2027-03',
    ])
  })

  test('el mes que se está mirando entra aunque se haya quedado sin nada', () => {
    // Estabas en marzo porque allí había un apunte y lo borras: sin esto, la tira
    // se quedaría sin ningún mes marcado, enseñando uno que ya no ofrece.
    const meses = mesesNavegables('2026-09', [], [], '2027-03')
    expect(meses[meses.length - 1]).toBe('2027-03')
  })

  test('un mes con algo siempre está en la lista, y no hay repetidos', () => {
    const meses = mesesNavegables(
      '2026-09',
      [plan('2026-06', []), plan('2026-07', [])],
      [gasto({ date: '2026-06-10' }), gasto({ id: 'g2', date: '2026-06-11' })],
    )
    expect(new Set(meses).size).toBe(meses.length)
    for (const mes of ['2026-06', '2026-07', '2026-09']) expect(meses).toContain(mes)
  })
})

test.describe('resumenPartidas', () => {
  test('suma solo los gastos de ese mes y de ese presupuesto', () => {
    const r = resumenPartidas(
      espejo([], [budget({ id: 'b1' }), budget({ id: 'b2', name: 'Casa', sort_order: 1, monthly_limit_cents: 10000 })]),
      [
        gasto({ id: 'g1', budget_id: 'b1', amount_cents: 6000, date: '2026-08-05' }),
        gasto({ id: 'g2', budget_id: 'b1', amount_cents: 4000, date: '2026-08-20' }),
        // De otro mes: no cuenta.
        gasto({ id: 'g3', budget_id: 'b1', amount_cents: 9900, date: '2026-07-31' }),
        // De otro presupuesto.
        gasto({ id: 'g4', budget_id: 'b2', amount_cents: 2500, date: '2026-08-10' }),
        // Sin partida: no cuenta para ninguna.
        gasto({ id: 'g5', budget_id: null, amount_cents: 5000, date: '2026-08-10' }),
      ],
      '2026-08',
    )
    expect(r.map(x => [x.partida.budgetId, x.gastado])).toEqual([['b1', 10000], ['b2', 2500]])
    expect(r[0].restante).toBe(20000)
    expect(r[0].porcentaje).toBe(33)
    expect(r[0].pasado).toBe(false)
  })

  // Un presupuesto sin gastos es justo lo que hay que ver a primeros de mes.
  test('los presupuestos sin gastos también salen, a cero', () => {
    const r = resumenPartidas(espejo([], [budget()]), [], '2026-08')
    expect(r).toHaveLength(1)
    expect(r[0].gastado).toBe(0)
    expect(r[0].porcentaje).toBe(0)
  })

  test('pasarse deja el restante en negativo y la barra al 100 %', () => {
    const r = resumenPartidas(
      espejo([], [budget({ monthly_limit_cents: 10000 })]),
      [gasto({ amount_cents: 34000 })],
      '2026-08',
    )
    expect(r[0].pasado).toBe(true)
    expect(r[0].restante).toBe(-24000)
    // Recortado: una barra del 340 % se saldría de la tarjeta.
    expect(r[0].porcentaje).toBe(100)
  })

  test('gastarlo justo no es pasarse', () => {
    const r = resumenPartidas(espejo([], [budget({ monthly_limit_cents: 10000 })]), [gasto({ amount_cents: 10000 })], '2026-08')
    expect(r[0].pasado).toBe(false)
    expect(r[0].restante).toBe(0)
  })

  // Las líneas que enseña la partida al desplegarse (03-09-2026). Tienen que ser
  // exactamente las que suma `gastado`, o la fila diría «412 de 350» sobre una
  // lista que suma otra cosa, y en el mismo orden que «El día a día».
  test('trae las líneas de cada partida, ordenadas como el día a día', () => {
    const r = resumenPartidas(
      espejo([], [budget({ id: 'b1' }), budget({ id: 'b2', name: 'Casa', sort_order: 1 })]),
      [
        gasto({ id: 'viejo', budget_id: 'b1', amount_cents: 6000, date: '2026-08-05' }),
        gasto({ id: 'nuevo', budget_id: 'b1', amount_cents: 4000, date: '2026-08-20' }),
        gasto({ id: 'otro-mes', budget_id: 'b1', amount_cents: 9900, date: '2026-07-31' }),
        gasto({ id: 'de-b2', budget_id: 'b2', amount_cents: 2500, date: '2026-08-10' }),
        gasto({ id: 'sin-partida', budget_id: null, amount_cents: 5000, date: '2026-08-10' }),
        ingreso({ id: 'entrada', budget_id: 'b1', amount_cents: 4000, date: '2026-08-21' }),
      ],
      '2026-08',
    )
    expect(r[0].apuntes.map(a => a.id)).toEqual(['nuevo', 'viejo'])
    expect(r[0].apuntes.reduce((t, a) => t + a.amount_cents, 0)).toBe(r[0].gastado)
    expect(r[1].apuntes.map(a => a.id)).toEqual(['de-b2'])
  })

  // Una partida borrada después de cerrarse el mes llega con `budgetId` a null y
  // sus gastos perdieron el suyo: no hay nada que enseñar dentro.
  test('una partida sin id viva no tiene líneas', () => {
    const sinEnlace = espejo([], [])
    const r = resumenPartidas(
      { ...sinEnlace, partidas: [{ budgetId: null, key: 'l1', name: 'Compra', emoji: null, limiteCents: 30000, sortOrder: 0 }] },
      [gasto({ budget_id: null, amount_cents: 5000 })],
      '2026-08',
    )
    expect(r[0].apuntes).toEqual([])
    expect(r[0].gastado).toBe(0)
  })

})

test.describe('los apuntes del mes', () => {
  test('apuntesDelMes trae gastos e ingresos juntos, del más reciente al más viejo', () => {
    const r = apuntesDelMes([
      gasto({ id: 'g-viejo', date: '2026-08-02' }),
      ingreso({ id: 'i', date: '2026-08-20' }),
      gasto({ id: 'g-nuevo', date: '2026-08-25' }),
      gasto({ id: 'otro-mes', date: '2026-07-30' }),
    ], '2026-08')
    expect(r.map(m => m.id)).toEqual(['g-nuevo', 'i', 'g-viejo'])
  })

  // Si un ingreso descontara de una partida, una devolución de 40 € "liberaría"
  // 40 € de la compra sin que nadie haya dejado de comprar.
  test('un ingreso no cuenta para ninguna partida', () => {
    const r = resumenPartidas(
      espejo([], [budget({ monthly_limit_cents: 30000 })]),
      [
        gasto({ id: 'g', budget_id: 'b1', amount_cents: 10000 }),
        // Aunque llegara con `budget_id` puesto —la base no deja, pero el
        // cálculo no puede depender de eso—, se queda fuera.
        ingreso({ id: 'i', budget_id: 'b1', amount_cents: 4000 }),
      ],
      '2026-08',
    )
    expect(r[0].gastado).toBe(10000)
  })

})

test.describe('los fijos y la cuenta del mes', () => {
  const FIJOS = [
    fijo({ id: 'in1', kind: 'ingreso', name: 'Nómina de Omar', amount_cents: 165000, sort_order: 0 }),
    fijo({ id: 'in2', kind: 'ingreso', name: 'Nómina de Sofía', amount_cents: 148000, sort_order: 1 }),
    fijo({ id: 'ga1', kind: 'gasto', name: 'Alquiler', amount_cents: 78000, sort_order: 0 }),
    fijo({ id: 'ga2', kind: 'gasto', name: 'Luz', amount_cents: 7400, sort_order: 1 }),
  ]

  test('fijosDe separa por tipo y respeta el orden de la pantalla', () => {
    expect(fijosDe(FIJOS, 'ingreso').map(f => f.id)).toEqual(['in1', 'in2'])
    expect(fijosDe(FIJOS, 'gasto').map(f => f.id)).toEqual(['ga1', 'ga2'])
  })

  test('con el mismo sort_order desempata el nombre', () => {
    const r = fijosDe([
      fijo({ id: 'z', name: 'Zumba', sort_order: 0 }),
      fijo({ id: 'a', name: 'Agua', sort_order: 0 }),
    ], 'gasto')
    expect(r.map(f => f.id)).toEqual(['a', 'z'])
  })

  test('sumaDeFijos suma solo los de su tipo', () => {
    expect(sumaDeFijos(FIJOS, 'ingreso')).toBe(313000)
    expect(sumaDeFijos(FIJOS, 'gasto')).toBe(85400)
  })

  // La cuenta entera, que es el número que la pantalla existe para dar.
  test('queda = fijos + ingresos apuntados − gastos apuntados', () => {
    const c = cuentaDelMes(espejo(FIJOS), [
      gasto({ id: 'g1', amount_cents: 6000 }),
      gasto({ id: 'g2', amount_cents: 4000, budget_id: null }),
      ingreso({ id: 'i1', amount_cents: 12000 }),
      // De otro mes: no toca la cuenta de este.
      gasto({ id: 'viejo', amount_cents: 99900, date: '2026-07-15' }),
    ], '2026-08')

    expect(c.ingresosFijos).toBe(313000)
    expect(c.gastosFijos).toBe(85400)
    expect(c.paraElMes).toBe(227600)
    expect(c.gastosApuntados).toBe(10000)
    expect(c.ingresosApuntados).toBe(12000)
    expect(c.queda).toBe(229600)
    expect(c.hayFijos).toBe(true)
  })

  // Sin fijos, «queda» sería el gasto del mes en negativo, que no significa
  // nada. La pantalla lo mira para enseñar otra cosa.
  test('sin ningún fijo lo dice, y la cuenta se queda en el gasto del mes', () => {
    const c = cuentaDelMes(espejo([]), [gasto({ amount_cents: 4200 })], '2026-08')
    expect(c.hayFijos).toBe(false)
    expect(c.paraElMes).toBe(0)
    expect(c.gastosApuntados).toBe(4200)
    expect(c.queda).toBe(-4200)
  })

  test('gastar más de lo que hay deja «queda» en negativo', () => {
    const c = cuentaDelMes(
      espejo([fijo({ kind: 'ingreso', amount_cents: 100000 }), fijo({ kind: 'gasto', amount_cents: 90000 })]),
      [gasto({ amount_cents: 15000 })],
      '2026-08',
    )
    expect(c.queda).toBe(-5000)
  })
})

test.describe('qué plantilla valía en un mes', () => {
  const FIJOS = [
    fijo({ id: 'in1', kind: 'ingreso', name: 'Nómina', amount_cents: 200000 }),
    fijo({ id: 'ga1', kind: 'gasto', name: 'Alquiler', amount_cents: 80000 }),
  ]
  const PARTIDAS = [budget({ id: 'b1', name: 'Compra', monthly_limit_cents: 40000 })]

  // Junio se cerró con otros números: 760 de alquiler y 350 de compra.
  const JUNIO = plan('2026-06', [
    linea({ id: 'l1', month: '2026-06', line: 'ingreso', name: 'Nómina', amount_cents: 200000 }),
    linea({ id: 'l2', month: '2026-06', line: 'gasto', name: 'Alquiler', amount_cents: 76000 }),
    linea({ id: 'l3', month: '2026-06', line: 'partida', budget_id: 'b1', name: 'Compra', amount_cents: 35000 }),
  ])

  test('el mes en curso es espejo de la plantilla', () => {
    const p = plantillaDelMes('2026-08', '2026-08', FIJOS, [], PARTIDAS, [JUNIO])
    expect(p.origen).toBe('plantilla')
    expect(p.fijos.map(f => f.amountCents)).toEqual([200000, 80000])
    expect(p.partidas[0].limiteCents).toBe(40000)
  })

  // Y por eso sus líneas se pueden abrir desde «Este mes»: llevan el id del fijo
  // vivo. Las de un mes cerrado no —son una copia que no sabe de dónde salió—, y
  // es lo que impide editar lo que ya se cerró.
  test('el espejo lleva el fijo vivo detrás; la copia, no', () => {
    const enCurso = plantillaDelMes('2026-08', '2026-08', FIJOS, [], PARTIDAS, [JUNIO])
    expect(enCurso.fijos.map(f => f.fixedId)).toEqual(['in1', 'ga1'])

    const junio = plantillaDelMes('2026-06', '2026-08', FIJOS, [], PARTIDAS, [JUNIO])
    expect(junio.origen).toBe('copia')
    expect(junio.fijos.map(f => f.fixedId)).toEqual([null, null])
  })

  // Un mes que aún no ha llegado sale **vacío** (03-09-2026): en un mes en el que
  // no ha pasado nada no hay nada que enseñar, y una cifra donde los demás meses
  // llevan un saldo se lee como un saldo.
  test('un mes por venir sale en cero', () => {
    const p = plantillaDelMes('2026-12', '2026-08', FIJOS, [], PARTIDAS, [])
    expect(p.origen).toBe('por-venir')
    expect(p.fijos).toEqual([])
    expect(p.partidas).toEqual([])
  })

  // Y la previsión se pide: entonces sí enseña las cifras de la plantilla, que es
  // lo único que se puede decir de diciembre en agosto y lo que va a heredar.
  test('con la previsión pedida, un mes por venir refleja la plantilla', () => {
    const p = plantillaDelMes('2026-12', '2026-08', FIJOS, [], PARTIDAS, [], true)
    expect(p.origen).toBe('por-venir')
    expect(p.fijos.map(f => f.amountCents)).toEqual([200000, 80000])
    expect(p.partidas[0].limiteCents).toBe(40000)
  })

  // La previsión es cosa del futuro: pedirla no puede reescribir un mes cerrado
  // ni cambiar el mes en curso, que ya es espejo de la plantilla.
  test('la previsión no toca ni el mes en curso ni uno cerrado', () => {
    expect(plantillaDelMes('2026-08', '2026-08', FIJOS, [], PARTIDAS, [JUNIO], true).origen).toBe('plantilla')
    const junio = plantillaDelMes('2026-06', '2026-08', FIJOS, [], PARTIDAS, [JUNIO], true)
    expect(junio.origen).toBe('copia')
    expect(junio.fijos.find(f => f.name === 'Alquiler')?.amountCents).toBe(76000)
  })

  // El caso entero: esto es lo que el cambio del 02-09-2026 vino a arreglar.
  test('un mes cerrado enseña lo que valía entonces, no lo de hoy', () => {
    const p = plantillaDelMes('2026-06', '2026-08', FIJOS, [], PARTIDAS, [JUNIO])
    expect(p.origen).toBe('copia')
    expect(p.fijos.find(f => f.name === 'Alquiler')?.amountCents).toBe(76000)
    expect(p.partidas[0].limiteCents).toBe(35000)
  })

  test('cambiar la plantilla no toca un mes ya cerrado', () => {
    const subido = [fijo({ id: 'ga1', kind: 'gasto', name: 'Alquiler', amount_cents: 99000 })]
    const p = plantillaDelMes('2026-06', '2026-08', subido, [], [], [JUNIO])
    expect(p.fijos.find(f => f.name === 'Alquiler')?.amountCents).toBe(76000)
  })

  // No inventarse el pasado es la mitad de la decisión. Enseñar la plantilla de
  // hoy en un mes que nunca se cerró es exactamente el error de antes.
  test('un mes terminado y sin cerrar no se rellena con la plantilla de hoy', () => {
    const p = plantillaDelMes('2026-07', '2026-08', FIJOS, [], PARTIDAS, [JUNIO])
    expect(p.origen).toBe('sin-plan')
    expect(p.fijos).toEqual([])
    expect(p.partidas).toEqual([])
  })

  // El cierre anticipado: la copia manda aunque el mes no haya terminado. Esto
  // es lo que hace que «dar septiembre por cerrado el día 28» signifique algo, y
  // se escribió al revés la primera vez —preguntando antes si el mes había
  // terminado—, con lo que la copia se guardaba y la pantalla la ignoraba.
  test('un mes en curso ya cerrado enseña su copia, no la plantilla', () => {
    const AGOSTO = plan('2026-08', [
      linea({ id: 'l1', month: '2026-08', line: 'gasto', name: 'Alquiler', amount_cents: 76000 }),
    ])
    const p = plantillaDelMes('2026-08', '2026-08', FIJOS, [], PARTIDAS, [AGOSTO])
    expect(p.origen).toBe('copia')
    expect(p.fijos.find(f => f.name === 'Alquiler')?.amountCents).toBe(76000)
    // Y la plantilla, que dice 80000, ya no lo toca.
    expect(p.partidas).toEqual([])
  })

  test('las líneas de la copia salen en el orden de la pantalla', () => {
    const desordenado = plan('2026-06', [
      linea({ id: 'z', month: '2026-06', line: 'gasto', name: 'Zumba', sort_order: 1 }),
      linea({ id: 'a', month: '2026-06', line: 'gasto', name: 'Agua', sort_order: 1 }),
      linea({ id: 'p', month: '2026-06', line: 'gasto', name: 'Primero', sort_order: 0 }),
    ])
    const p = plantillaDelMes('2026-06', '2026-08', [], [], [], [desordenado])
    expect(p.fijos.map(f => f.name)).toEqual(['Primero', 'Agua', 'Zumba'])
  })
})

// Un fijo que un mes sale distinto: la limpieza son 120 € y en agosto fueron 150.
// La referencia no se mueve y el mes dice 150 — que es la diferencia entre «este
// mes han sido 150» y «ahora son 150», y la razón entera de que esto exista.
test.describe('los ajustes de un fijo en un mes', () => {
  const LIMPIEZA = fijo({ id: 'fx1', kind: 'gasto', name: 'Limpieza', amount_cents: 12000 })
  const NOMINA = fijo({ id: 'fx2', kind: 'ingreso', name: 'Nómina', amount_cents: 200000 })

  function ajuste(over: Partial<FixedEntryOverride> = {}): FixedEntryOverride {
    return {
      id: 'o1',
      family_id: 'f1',
      fixed_entry_id: 'fx1',
      month: '2026-08',
      amount_cents: 15000,
      created_by: 'u1',
      created_at: '2026-08-20T10:00:00',
      updated_at: '2026-08-20T10:00:00',
      ...over,
    }
  }

  const agosto = (overrides: FixedEntryOverride[]) =>
    plantillaDelMes('2026-08', '2026-08', [LIMPIEZA, NOMINA], overrides, [], [])

  test('el mes ajustado vale el ajuste y guarda la referencia al lado', () => {
    const limpieza = agosto([ajuste()]).fijos.find(f => f.name === 'Limpieza')
    expect(limpieza?.amountCents).toBe(15000)
    expect(limpieza?.referenciaCents).toBe(12000)
  })

  test('sin ajuste no hay dos cifras que contar', () => {
    const limpieza = agosto([]).fijos.find(f => f.name === 'Limpieza')
    expect(limpieza?.amountCents).toBe(12000)
    expect(limpieza?.referenciaCents).toBeNull()
  })

  // Lo que pide la casa: unos meses más y otros menos, sin tocar la referencia.
  test('el ajuste es de su mes y no se contagia al siguiente', () => {
    const septiembre = plantillaDelMes('2026-09', '2026-09', [LIMPIEZA], [ajuste()], [], [])
    expect(septiembre.fijos[0].amountCents).toBe(12000)
    expect(septiembre.fijos[0].referenciaCents).toBeNull()
  })

  test('el ajuste de un fijo no toca a los demás', () => {
    const nomina = agosto([ajuste()]).fijos.find(f => f.name === 'Nómina')
    expect(nomina?.amountCents).toBe(200000)
    expect(nomina?.referenciaCents).toBeNull()
  })

  // Se guarda igual —es lo que se tecleó— pero no se cuenta como ajuste: enseñar
  // «la referencia son 120 €» debajo de un 120 € sería ruido.
  test('un ajuste que cae en la referencia no se enseña como ajuste', () => {
    const limpieza = agosto([ajuste({ amount_cents: 12000 })]).fijos.find(f => f.name === 'Limpieza')
    expect(limpieza?.amountCents).toBe(12000)
    expect(limpieza?.referenciaCents).toBeNull()
  })

  test('la cuenta del mes cuenta el ajuste, no la referencia', () => {
    const c = cuentaDelMes(agosto([ajuste()]), [], '2026-08')
    expect(c.gastosFijos).toBe(15000)
    expect(c.paraElMes).toBe(200000 - 15000)
  })

  // Un mes cerrado copió el importe que tuvo, así que un ajuste puesto hoy no
  // puede moverlo. Y su línea no sabe cuál era la referencia entonces.
  test('un mes cerrado no mira los ajustes', () => {
    const AGOSTO = plan('2026-08', [
      linea({ id: 'l1', month: '2026-08', line: 'gasto', name: 'Limpieza', amount_cents: 12000 }),
    ])
    const p = plantillaDelMes('2026-08', '2026-08', [LIMPIEZA], [ajuste()], [], [AGOSTO])
    expect(p.origen).toBe('copia')
    expect(p.fijos[0].amountCents).toBe(12000)
    expect(p.fijos[0].referenciaCents).toBeNull()
  })

  test('ajusteDelMes encuentra el del fijo y el mes, y solo ese', () => {
    const ajustes = [ajuste(), ajuste({ id: 'o2', month: '2026-09', amount_cents: 9000 })]
    expect(ajusteDelMes(ajustes, 'fx1', '2026-09')?.amount_cents).toBe(9000)
    expect(ajusteDelMes(ajustes, 'fx1', '2026-10')).toBeUndefined()
    expect(ajusteDelMes(ajustes, 'fx2', '2026-08')).toBeUndefined()
  })
})

test.describe('la cuenta y las partidas de un mes cerrado', () => {
  const JUNIO = plan('2026-06', [
    linea({ id: 'l1', month: '2026-06', line: 'ingreso', name: 'Nómina', amount_cents: 200000 }),
    linea({ id: 'l2', month: '2026-06', line: 'gasto', name: 'Alquiler', amount_cents: 76000 }),
    linea({ id: 'l3', month: '2026-06', line: 'partida', budget_id: 'b1', name: 'Compra', amount_cents: 35000 }),
  ])
  const junio = () => plantillaDelMes('2026-06', '2026-08', [], [], [], [JUNIO])

  test('la cuenta sale de la copia y dice de dónde sale', () => {
    const c = cuentaDelMes(junio(), [gasto({ id: 'g', amount_cents: 5000, date: '2026-06-10' })], '2026-06')
    expect(c.origen).toBe('copia')
    expect(c.ingresosFijos).toBe(200000)
    expect(c.gastosFijos).toBe(76000)
    expect(c.paraElMes).toBe(124000)
    expect(c.queda).toBe(119000)
  })

  test('la barra de la partida se mide contra el límite de aquel mes', () => {
    const r = resumenPartidas(junio(), [
      gasto({ id: 'g', budget_id: 'b1', amount_cents: 30000, date: '2026-06-10' }),
    ], '2026-06')
    expect(r[0].partida.limiteCents).toBe(35000)
    expect(r[0].restante).toBe(5000)
    // Con el límite de hoy (400 €) no se habría pasado ni de lejos; con el de
    // junio (350 €) va justo. Es justo lo que hay que poder ver.
    expect(r[0].pasado).toBe(false)
  })

  // Borrar una partida en abril no puede dejar a junio con un hueco donde decía
  // «Compra 350 €». La línea guarda el nombre y sobrevive sin `budget_id`.
  test('una partida borrada después sigue saliendo en el mes que ya se cerró', () => {
    const sinEnlace = plan('2026-06', [
      linea({ id: 'l3', month: '2026-06', line: 'partida', budget_id: null, name: 'Compra', amount_cents: 35000 }),
    ])
    const r = resumenPartidas(plantillaDelMes('2026-06', '2026-08', [], [], [], [sinEnlace]), [], '2026-06')
    expect(r[0].partida.name).toBe('Compra')
    expect(r[0].partida.budgetId).toBeNull()
    // Sus gastos perdieron el `budget_id` con ella, así que ya no cuentan aquí:
    // están en «sin partida», que es donde de verdad están.
    expect(r[0].gastado).toBe(0)
  })

  // Sin plan no se puede decir qué quedó, y decir cero sería mentir distinto.
  test('un mes sin plan no da cuenta, solo lo apuntado', () => {
    const c = cuentaDelMes(
      plantillaDelMes('2026-07', '2026-08', [], [], [], []),
      [gasto({ id: 'g', amount_cents: 4200, date: '2026-07-10' })],
      '2026-07',
    )
    expect(c.origen).toBe('sin-plan')
    expect(c.hayFijos).toBe(false)
    expect(c.gastosApuntados).toBe(4200)
  })
})

// La frase bajo la cifra grande (27-12-2026): el mes de hoy cerrado a mano decía «queda este mes»
// bajo la pastilla de «Cerrado». Cada caso con saldo positivo, negativo y a cero.
test.describe('qué dice la cifra de la cuenta', () => {
  const HOY = '2026-06'
  const cuenta = (origen: 'plantilla' | 'copia' | 'por-venir' | 'sin-plan', queda: number, hayFijos = true, apuntado = 0) =>
    ({ origen, queda, hayFijos, gastosApuntados: apuntado, ingresosApuntados: 0 })

  test('el mes en curso, sin cerrar: queda o de más, y el cero queda', () => {
    expect(fraseDelSaldo(cuenta('plantilla', 12000), HOY, HOY)).toBe('quedaEsteMes')
    expect(fraseDelSaldo(cuenta('plantilla', 0), HOY, HOY)).toBe('quedaEsteMes')
    expect(fraseDelSaldo(cuenta('plantilla', -500), HOY, HOY)).toBe('deMasEsteMes')
  })

  test('el mes en curso cerrado a mano lo dice, en presente porque se sigue apuntando', () => {
    expect(fraseDelSaldo(cuenta('copia', 12000), HOY, HOY)).toBe('quedaEsteMesCerrado')
    expect(fraseDelSaldo(cuenta('copia', 0), HOY, HOY)).toBe('quedaEsteMesCerrado')
    expect(fraseDelSaldo(cuenta('copia', -500), HOY, HOY)).toBe('deMasEsteMesCerrado')
    expect(fraseDelSaldo(cuenta('copia', 0, false, 3000), HOY, HOY)).toBe('gastadoEsteMesCerrado')
  })

  test('un mes que ya terminó habla en pasado, cerrado o no', () => {
    for (const origen of ['copia', 'plantilla'] as const) {
      expect(fraseDelSaldo(cuenta(origen, 12000), '2026-05', HOY)).toBe('quedoEseMes')
      expect(fraseDelSaldo(cuenta(origen, 0), '2026-05', HOY)).toBe('quedoEseMes')
      expect(fraseDelSaldo(cuenta(origen, -500), '2026-05', HOY)).toBe('deMasEseMes')
    }
    expect(fraseDelSaldo(cuenta('sin-plan', 0, false, 4200), '2026-05', HOY)).toBe('gastadoEseMes')
  })

  test('un mes por venir habla en condicional, o dice lo apuntado, o que no ha empezado', () => {
    expect(fraseDelSaldo(cuenta('por-venir', 12000), '2026-07', HOY)).toBe('quedariaEseMes')
    expect(fraseDelSaldo(cuenta('por-venir', 0), '2026-07', HOY)).toBe('quedariaEseMes')
    expect(fraseDelSaldo(cuenta('por-venir', -500), '2026-07', HOY)).toBe('deMasEseMes')
    expect(fraseDelSaldo(cuenta('por-venir', 0, false, 3000), '2026-07', HOY)).toBe('apuntadoParaEseMes')
    expect(fraseDelSaldo(cuenta('por-venir', 0, false, 0), '2026-07', HOY)).toBe('aunNoHaEmpezado')
  })

  test('sin fijos, el mes en curso dice lo gastado', () => {
    expect(fraseDelSaldo(cuenta('plantilla', 0, false, 3000), HOY, HOY)).toBe('gastadoEsteMes')
  })
})

test.describe('lo que ya existía en un mes', () => {
  // La guarda contra los meses inventados (03-09-2026): agosto se cerró el 1 de
  // septiembre copiando unas nóminas creadas ese mismo día 1.
  test('algo creado después de que el mes acabara no estuvo en él', () => {
    expect(existiaEnElMes('2026-09-01T08:00:00', '2026-08')).toBe(false)
    expect(existiaEnElMes('2026-12-31T23:59:59', '2026-08')).toBe(false)
  })

  // A mitad de mes sí cuenta: estuvo en ese mes, aunque fuera media.
  test('algo creado dentro del mes, o antes, sí estuvo', () => {
    expect(existiaEnElMes('2026-08-15T10:00:00', '2026-08')).toBe(true)
    expect(existiaEnElMes('2026-08-31T23:59:59', '2026-08')).toBe(true)
    expect(existiaEnElMes('2025-01-02T00:00:00', '2026-08')).toBe(true)
  })

  // Diciembre a enero es donde se rompe una comparación de cadenas ingenua.
  test('el salto de año no la despista', () => {
    expect(existiaEnElMes('2026-12-31T23:00:00', '2026-12')).toBe(true)
    expect(existiaEnElMes('2027-01-01T00:00:00', '2026-12')).toBe(false)
  })
})

// Lo que dibuja «Evolución» (04-09-2026). Lo interesante de estas cuatro no es la
// aritmética, es qué hacen cuando **no hay con qué comparar**: es la mitad de los
// casos en una casa que lleva dos meses con la app.

test.describe('el ritmo del mes', () => {
  test('el acumulado no baja nunca y suma por días', () => {
    const r = gastoAcumulado([
      gasto({ id: 'a', date: '2026-08-03', amount_cents: 1000 }),
      gasto({ id: 'b', date: '2026-08-03', amount_cents: 500 }),
      gasto({ id: 'c', date: '2026-08-10', amount_cents: 2000 }),
      gasto({ id: 'otro-mes', date: '2026-07-10', amount_cents: 9999 }),
    ], '2026-08')

    expect(r).toHaveLength(31)
    expect(r[0]).toBe(0)          // día 1
    expect(r[2]).toBe(1500)       // día 3, los dos juntos
    expect(r[8]).toBe(1500)       // día 9, sin nada nuevo: se mantiene
    expect(r[9]).toBe(3500)       // día 10
    expect(r[30]).toBe(3500)      // y así hasta el final
    // Nunca baja: es lo que deja comparar dos meses por su forma.
    expect(r.every((v, i) => i === 0 || v >= r[i - 1])).toBe(true)
  })

  test('un ingreso no baja la línea: es lo gastado, no un saldo', () => {
    const r = gastoAcumulado([
      gasto({ id: 'g', date: '2026-08-05', amount_cents: 3000 }),
      ingreso({ id: 'i', date: '2026-08-06', amount_cents: 5000 }),
    ], '2026-08')
    expect(r[30]).toBe(3000)
  })

  test('febrero tiene 28 días y un mes sin gasto son todo ceros', () => {
    expect(gastoAcumulado([], '2026-02')).toHaveLength(28)
    expect(gastoAcumulado([], '2026-08').every(v => v === 0)).toBe(true)
    expect(diasDelMes('2026-02')).toBe(28)
    expect(diasDelMes('2024-02')).toBe(29)
    expect(diasDelMes('2026-04')).toBe(30)
  })

  test('el ritmo habitual promedia los meses cerrados y estira el último día', () => {
    const r = ritmoHabitual(
      [plan('2026-06', []), plan('2026-07', [])],
      [
        gasto({ id: 'a', date: '2026-06-01', amount_cents: 1000 }),
        gasto({ id: 'b', date: '2026-07-01', amount_cents: 3000 }),
      ],
      '2026-08',
    )
    // Los dos gastan todo el día 1: la media es 2000 desde el primer día.
    expect(r[0]).toBe(2000)
    // Junio tiene 30 días; el 31 no se hunde a cero, se estira el último.
    expect(r[30]).toBe(2000)
  })

  test('sin ningún mes cerrado con gasto no hay ritmo', () => {
    expect(ritmoHabitual([], [], '2026-08')).toEqual([])
    // Un mes cerrado pero sin gastar nada tampoco sirve de referencia.
    expect(ritmoHabitual([plan('2026-07', [])], [], '2026-08')).toEqual([])
    // Ni el mes en curso, que está a medias.
    expect(ritmoHabitual(
      [plan('2026-08', [])],
      [gasto({ id: 'a', date: '2026-08-01', amount_cents: 1000 })],
      '2026-08',
    )).toEqual([])
  })
})

test.describe('la variación de cada trozo', () => {
  const trozo = (nombre: string, total: number, key = nombre): TrozoDelReparto =>
    ({ key, nombre, emoji: null, total, porcentaje: 0, variacion: null })

  test('compara por nombre, que es lo que sobrevive al cambio de mes', () => {
    // Las claves son distintas a propósito: en un mes cerrado son ids de líneas
    // del plan y en el actual son ids de partidas.
    const r = conVariacion(
      [trozo('Compra', 12000, 'b1')],
      [trozo('Compra', 10000, 'linea-de-junio')],
    )
    expect(r[0].variacion).toBe(20)
  })

  test('baja, sube y redondea', () => {
    const r = conVariacion(
      [trozo('Compra', 8000), trozo('Coche', 10000)],
      [trozo('Compra', 10000), trozo('Coche', 3000)],
    )
    expect(r[0].variacion).toBe(-20)
    expect(r[1].variacion).toBe(233)
  })

  test('null cuando no hay con qué comparar, que no es cero', () => {
    // Sin mes anterior, con un trozo que no existía, y con uno que estaba a cero.
    expect(conVariacion([trozo('Compra', 100)], [])[0].variacion).toBeNull()
    expect(conVariacion([trozo('Ocio', 100)], [trozo('Compra', 100)])[0].variacion).toBeNull()
    expect(conVariacion([trozo('Compra', 100)], [trozo('Compra', 0)])[0].variacion).toBeNull()
  })

  test('«Otras» no se compara: no agrupa lo mismo cada mes', () => {
    const r = conVariacion(
      [{ ...trozo('Otras', 5000), key: 'otras' }],
      [{ ...trozo('Otras', 1000), key: 'otras' }],
    )
    expect(r[0].variacion).toBeNull()
  })
})

test.describe('las partidas que se pasan a menudo', () => {
  const LIMITE = [budget({ id: 'b1', name: 'Compra', monthly_limit_cents: 10000 })]

  /** Un plan cerrado con la compra a 100 € y lo gastado ese mes. */
  const mesCerrado = (month: string) => plan(month, [
    linea({ id: `l-${month}`, month, line: 'partida', budget_id: 'b1', name: 'Compra', amount_cents: 10000 }),
  ])

  test('sale la que se pasa más veces de las que no', () => {
    const r = partidasQueSePasan('2026-08', 3, '2026-09', [], [], LIMITE,
      [mesCerrado('2026-06'), mesCerrado('2026-07'), mesCerrado('2026-08')],
      [
        gasto({ id: 'a', date: '2026-06-05', budget_id: 'b1', amount_cents: 15000 }),
        gasto({ id: 'b', date: '2026-07-05', budget_id: 'b1', amount_cents: 12000 }),
        gasto({ id: 'c', date: '2026-08-05', budget_id: 'b1', amount_cents: 4000 }),
      ])
    expect(r).toEqual([{ nombre: 'Compra', veces: 2, de: 3 }])
  })

  test('pasarse la mitad de las veces no es una costumbre', () => {
    const r = partidasQueSePasan('2026-08', 3, '2026-09', [], [], LIMITE,
      [mesCerrado('2026-07'), mesCerrado('2026-08')],
      [gasto({ id: 'a', date: '2026-07-05', budget_id: 'b1', amount_cents: 15000 })])
    expect(r).toEqual([])
  })

  test('con un solo mes no se dice nada, por muy pasado que esté', () => {
    const r = partidasQueSePasan('2026-08', 3, '2026-09', [], [], LIMITE,
      [mesCerrado('2026-08')],
      [gasto({ id: 'a', date: '2026-08-05', budget_id: 'b1', amount_cents: 99000 })])
    expect(r).toEqual([])
  })

  test('los meses sin plan no cuentan para el denominador', () => {
    // Julio no se cerró nunca: de él no se sabe qué límite había.
    const r = partidasQueSePasan('2026-08', 3, '2026-09', [], [], LIMITE,
      [mesCerrado('2026-06'), mesCerrado('2026-08')],
      [
        gasto({ id: 'a', date: '2026-06-05', budget_id: 'b1', amount_cents: 15000 }),
        gasto({ id: 'b', date: '2026-08-05', budget_id: 'b1', amount_cents: 15000 }),
      ])
    expect(r).toEqual([{ nombre: 'Compra', veces: 2, de: 2 }])
  })
})

test.describe('en qué se reparte lo que entra', () => {
  const FIJOS = [
    fijo({ id: 'in', kind: 'ingreso', name: 'Nómina', amount_cents: 200000 }),
    fijo({ id: 'ga', kind: 'gasto', name: 'Alquiler', amount_cents: 80000 }),
  ]

  test('las cuatro partes suman lo que entra', () => {
    const r = repartoDeLoQueEntra(
      espejo(FIJOS, [budget({ id: 'b1', monthly_limit_cents: 30000 })]),
      [
        gasto({ id: 'a', budget_id: 'b1', amount_cents: 25000 }),
        gasto({ id: 'b', budget_id: null, amount_cents: 5000 }),
        ingreso({ id: 'i', amount_cents: 10000 }),
      ],
      '2026-08',
    )!
    expect(r.entra).toBe(210000)
    expect(r.gastosFijos).toBe(80000)
    expect(r.enPartidas).toBe(25000)
    expect(r.otrosGastos).toBe(5000)
    expect(r.queda).toBe(100000)
    expect(r.gastosFijos + r.enPartidas + r.otrosGastos + r.queda).toBe(r.entra)
  })

  test('sin nada que entre no hay proporción que dar', () => {
    expect(repartoDeLoQueEntra(espejo([], []), [gasto({ id: 'a' })], '2026-08')).toBeNull()
  })

  test('un mes que se fue de las manos deja «queda» en negativo', () => {
    const r = repartoDeLoQueEntra(
      espejo(FIJOS, []),
      [gasto({ id: 'a', budget_id: null, amount_cents: 200000 })],
      '2026-08',
    )!
    expect(r.queda).toBe(-80000)
  })
})

// ─── Las cuentas del año (14-09-2026) ────────────────────────────────────────
//
// El bloque de cabecera de «Estadísticas». Lo que hay que comprobar no es la
// suma —eso es un `reduce`— sino **sobre qué** suma: que un mes del que no consta
// nada no entra, y que por tanto la media se hace sobre los meses que hay y no
// sobre doce.
test.describe('las cuentas del año', () => {
  const FIJOS = [
    fijo({ id: 'in1', kind: 'ingreso', name: 'Nómina', amount_cents: 200000 }),
    fijo({ id: 'ga1', kind: 'gasto', name: 'Alquiler', amount_cents: 80000 }),
  ]
  const JUNIO = plan('2026-06', [
    linea({ id: 'j1', month: '2026-06', line: 'ingreso', name: 'Nómina', amount_cents: 150000 }),
    linea({ id: 'j2', month: '2026-06', line: 'gasto', name: 'Alquiler', amount_cents: 76000 }),
  ])
  const JULIO = plan('2026-07', [
    linea({ id: 'l1', month: '2026-07', line: 'ingreso', name: 'Nómina', amount_cents: 150000 }),
    linea({ id: 'l2', month: '2026-07', line: 'gasto', name: 'Alquiler', amount_cents: 76000 }),
  ])

  test('suma los meses del año que tienen datos, y solo esos', () => {
    const r = cuentasDelAño('2026', '2026-08', FIJOS, [], [], [JUNIO, JULIO], [])
    expect(r.meses.map(m => m.mes)).toEqual(['2026-06', '2026-07', '2026-08'])
    // 150.000 + 150.000 + 200.000 de lo que entra; 76.000 + 76.000 + 80.000 de lo que sale.
    expect(r.entra).toBe(500000)
    expect(r.sale).toBe(232000)
    expect(r.queda).toBe(268000)
  })

  // Lo que sostiene la frase de la pantalla: «de media quedan X al mes». Si se
  // promediara sobre doce, un año recién empezado diría una cifra ridícula.
  test('la media se hace sobre los meses que hay, no sobre doce', () => {
    const r = cuentasDelAño('2026', '2026-08', FIJOS, [], [], [JUNIO, JULIO], [])
    expect(r.meses).toHaveLength(3)
    expect(r.media).toBe(Math.round(268000 / 3))
  })

  test('un mes del que no consta nada no entra, ni siquiera como cero', () => {
    // Sin el plan de julio, julio es un mes pasado que nunca se cerró.
    const r = cuentasDelAño('2026', '2026-08', FIJOS, [], [], [JUNIO], [])
    expect(r.meses.map(m => m.mes)).toEqual(['2026-06', '2026-08'])
    expect(r.media).toBe(Math.round(r.queda / 2))
  })

  test('los meses que aún no han llegado no cuentan', () => {
    const r = cuentasDelAño('2026', '2026-08', FIJOS, [], [], [JUNIO, JULIO], [])
    // Agosto es el último: septiembre y los que vienen no salen.
    expect(r.meses.at(-1)!.mes).toBe('2026-08')
  })

  test('un año sin nada no divide entre cero', () => {
    const r = cuentasDelAño('2025', '2026-08', FIJOS, [], [], [], [])
    expect(r).toMatchObject({ meses: [], entra: 0, sale: 0, queda: 0, media: 0 })
  })

  test('lo apuntado a mano suma al año por su fecha', () => {
    const r = cuentasDelAño('2026', '2026-08', FIJOS, [], [], [JUNIO, JULIO], [
      gasto({ id: 'g', amount_cents: 5000, date: '2026-08-10' }),
      gasto({ id: 'otro-ano', amount_cents: 99900, date: '2025-08-10' }),
    ])
    expect(r.sale).toBe(237000)
  })
})

// ─── En qué se va, de varios meses (14-09-2026) ──────────────────────────────
//
// Lo delicado aquí es por qué se agrupa por el nombre: la clave de un fijo es el
// id de su línea y cada mes cerrado guardó la suya, así que agrupar por clave
// daría el mismo alquiler repetido una vez por mes.
test.describe('el reparto acumulado', () => {
  const FIJOS = [fijo({ id: 'ga1', kind: 'gasto', name: 'Alquiler', amount_cents: 80000 })]
  const JUNIO = plan('2026-06', [
    linea({ id: 'j1', month: '2026-06', line: 'gasto', name: 'Alquiler', amount_cents: 76000 }),
  ])
  const JULIO = plan('2026-07', [
    linea({ id: 'l1', month: '2026-07', line: 'gasto', name: 'Alquiler', amount_cents: 76000 }),
  ])

  test('el mismo fijo de tres meses es una fila, no tres', () => {
    const r = repartoAcumulado(['2026-06', '2026-07', '2026-08'], '2026-08', FIJOS, [], [], [JUNIO, JULIO], [])
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ nombre: 'Alquiler', total: 232000, porcentaje: 100 })
  })

  // Cada mes con su importe: si el alquiler subió, la suma lo nota.
  test('cada mes entra con lo que valía entonces', () => {
    const r = repartoAcumulado(['2026-06', '2026-08'], '2026-08', FIJOS, [], [], [JUNIO], [])
    expect(r[0].total).toBe(156000)
  })

  test('el nombre se agrupa sin tildes ni mayúsculas', () => {
    const r = repartoAcumulado(['2026-06', '2026-07'], '2026-08', [], [], [], [
      plan('2026-06', [linea({ id: 'a', month: '2026-06', line: 'gasto', name: 'Farmacia', amount_cents: 1000 })]),
      plan('2026-07', [linea({ id: 'b', month: '2026-07', line: 'gasto', name: 'farmacia', amount_cents: 2000 })]),
    ], [])
    expect(r).toHaveLength(1)
    expect(r[0].total).toBe(3000)
  })

  test('un mes sin plan se salta, no suma cero', () => {
    // Julio no tiene plan: sus cifras no existen y no deben inventarse.
    const r = repartoAcumulado(['2026-06', '2026-07'], '2026-08', FIJOS, [], [], [JUNIO], [])
    expect(r[0].total).toBe(76000)
  })

  test('lo apuntado sin partida se cuenta aparte y se nombra', () => {
    const r = repartoAcumulado(['2026-08'], '2026-08', [], [], [], [], [
      gasto({ id: 'g', budget_id: null, amount_cents: 4000, date: '2026-08-02' }),
    ])
    expect(r.map(t => t.nombre)).toEqual(['Sin partida'])
  })

  // Doce filas dejan de ser un gráfico y son una lista, igual que en el reparto
  // de un mes.
  test('corta en el máximo y junta el resto en «Otras»', () => {
    const planGordo = plan('2026-08', Array.from({ length: 5 }, (_, i) => linea({
      id: `x${i}`, month: '2026-08', line: 'gasto', name: `Cosa ${i}`, amount_cents: (5 - i) * 1000,
    })))
    const r = repartoAcumulado(['2026-08'], '2026-09', [], [], [], [planGordo], [], 3)
    expect(r.map(t => t.nombre)).toEqual(['Cosa 0', 'Cosa 1', 'Cosa 2', 'Otras'])
    expect(r.at(-1)!.total).toBe(3000)
  })

  test('sin nada que repartir viene vacío', () => {
    expect(repartoAcumulado(['2026-08'], '2026-08', [], [], [], [], [])).toEqual([])
  })

  // Los porcentajes son sobre el total, incluida «Otras»: si no, la lista no
  // sumaría el año y el anillo mentiría.
  test('los porcentajes se calculan sobre el total entero', () => {
    const r = repartoAcumulado(['2026-08'], '2026-08', [], [], [], [], [
      gasto({ id: 'a', budget_id: null, amount_cents: 7500, date: '2026-08-01' }),
    ])
    expect(r[0].porcentaje).toBe(100)
  })
})

// ─── Lo que más se repite (14-09-2026) ───────────────────────────────────────
//
// Es primo de `descripcionesFrecuentes` y hace lo contrario: aquella ordena por
// veces para ahorrar tecleo; esta por dinero, para contestar en qué se va.
test.describe('los conceptos repetidos', () => {
  test('ordena por lo que suman y no por cuántas veces', () => {
    const r = conceptosRepetidos([
      gasto({ id: 'c1', description: 'Café', amount_cents: 120, date: '2026-08-01' }),
      gasto({ id: 'c2', description: 'Café', amount_cents: 120, date: '2026-08-02' }),
      gasto({ id: 'c3', description: 'Café', amount_cents: 120, date: '2026-08-03' }),
      gasto({ id: 'd1', description: 'Dentista', amount_cents: 9000, date: '2026-08-04' }),
      gasto({ id: 'd2', description: 'Dentista', amount_cents: 9000, date: '2026-08-05' }),
    ], '2026')
    expect(r.map(c => c.texto)).toEqual(['Dentista', 'Café'])
    expect(r[0]).toMatchObject({ veces: 2, total: 18000, media: 9000 })
  })

  // Un gasto único no es un hábito: es una compra, y ya sale en el desglose.
  test('lo que solo pasó una vez no es un concepto repetido', () => {
    const r = conceptosRepetidos([
      gasto({ id: 'u', description: 'Lavadora', amount_cents: 40000, date: '2026-08-01' }),
    ], '2026')
    expect(r).toEqual([])
  })

  test('agrupa sin tildes ni mayúsculas, como el buscador', () => {
    const r = conceptosRepetidos([
      gasto({ id: 'a', description: 'Farmacia', amount_cents: 1000, date: '2026-08-01' }),
      gasto({ id: 'b', description: 'farmacía', amount_cents: 3000, date: '2026-08-02' }),
    ], '2026')
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ veces: 2, total: 4000, media: 2000 })
  })

  test('el texto que se enseña es el de la última vez', () => {
    const r = conceptosRepetidos([
      gasto({ id: 'a', description: 'compra', amount_cents: 1000, date: '2026-08-01' }),
      gasto({ id: 'c', description: 'COMPRA', amount_cents: 1000, date: '2026-08-10' }),
    ], '2026')
    expect(r[0].texto).toBe('COMPRA')
  })

  test('solo cuenta el año que se le pide', () => {
    const r = conceptosRepetidos([
      gasto({ id: 'a', description: 'Gasolina', amount_cents: 5000, date: '2026-08-01' }),
      gasto({ id: 'b', description: 'Gasolina', amount_cents: 5000, date: '2026-08-02' }),
      gasto({ id: 'c', description: 'Gasolina', amount_cents: 9900, date: '2025-08-02' }),
    ], '2026')
    expect(r[0]).toMatchObject({ veces: 2, total: 10000 })
  })

  // Un ingreso no se «va» a ninguna parte, igual que en el reparto.
  test('los ingresos no cuentan', () => {
    const r = conceptosRepetidos([
      ingreso({ id: 'a', description: 'Clases', amount_cents: 5000, date: '2026-08-01' }),
      ingreso({ id: 'b', description: 'Clases', amount_cents: 5000, date: '2026-08-02' }),
    ], '2026')
    expect(r).toEqual([])
  })

  test('un apunte sin texto no es un concepto', () => {
    const r = conceptosRepetidos([
      gasto({ id: 'a', description: null, amount_cents: 1000, date: '2026-08-01' }),
      gasto({ id: 'b', description: '   ', amount_cents: 1000, date: '2026-08-02' }),
    ], '2026')
    expect(r).toEqual([])
  })
})

test.describe('la serie de meses del resumen', () => {
  const FIJOS = [
    fijo({ id: 'in1', kind: 'ingreso', name: 'Nómina', amount_cents: 200000 }),
    fijo({ id: 'ga1', kind: 'gasto', name: 'Alquiler', amount_cents: 80000 }),
  ]
  const JUNIO = plan('2026-06', [
    linea({ id: 'j1', month: '2026-06', line: 'ingreso', name: 'Nómina', amount_cents: 150000 }),
    linea({ id: 'j2', month: '2026-06', line: 'gasto', name: 'Alquiler', amount_cents: 76000 }),
  ])
  // Julio con contenido. Estos tests solo necesitaban un mes en medio, y hasta el
  // 14-09-2026 valía uno cerrado y vacío; desde que esos se saltan, un julio vacío
  // haría que probaran otra cosa.
  const JULIO = plan('2026-07', [
    linea({ id: 'l1', month: '2026-07', line: 'ingreso', name: 'Nómina', amount_cents: 150000 }),
    linea({ id: 'l2', month: '2026-07', line: 'gasto', name: 'Alquiler', amount_cents: 76000 }),
  ])

  test('va del más viejo al más nuevo, que es como se leen las barras', () => {
    const r = serieDeMeses('2026-08', 3, '2026-08', FIJOS, [], [], [JUNIO, JULIO], [])
    expect(r.map(m => m.mes)).toEqual(['2026-06', '2026-07', '2026-08'])
  })

  // Cada mes con **sus** fijos: junio se cerró con 150.000 de nómina y agosto,
  // que está en curso, tira de la plantilla, que dice 200.000.
  test('cada mes cuenta con los fijos que tenía entonces', () => {
    const r = serieDeMeses('2026-08', 3, '2026-08', FIJOS, [], [], [JUNIO, JULIO], [])
    expect(r[0]).toMatchObject({ mes: '2026-06', entra: 150000, sale: 76000, queda: 74000 })
    expect(r[2]).toMatchObject({ mes: '2026-08', entra: 200000, sale: 80000, queda: 120000 })
  })

  test('lo apuntado a mano suma a los fijos de su mes', () => {
    const r = serieDeMeses('2026-08', 1, '2026-08', FIJOS, [], [], [], [
      gasto({ id: 'g', amount_cents: 5000, date: '2026-08-10' }),
      ingreso({ id: 'i', amount_cents: 3000, date: '2026-08-11' }),
      gasto({ id: 'otro-mes', amount_cents: 99900, date: '2026-07-01' }),
    ])
    expect(r[0]).toMatchObject({ entra: 203000, sale: 85000 })
  })

  // Una barra a cero diría «ese mes no gastasteis nada», que es distinto de «de
  // ese mes no sabemos». El hueco es lo honesto.
  test('un mes sin plan se cae de la serie en vez de salir a cero', () => {
    const r = serieDeMeses('2026-08', 3, '2026-08', FIJOS, [], [], [JUNIO], [])
    expect(r.map(m => m.mes)).toEqual(['2026-06', '2026-08'])
  })

  // ─── Un mes cerrado y vacío (14-09-2026) ───────────────────────────────────
  //
  // La regla de arriba miraba cómo está **guardado** el mes y no lo que dice. Un
  // mes sin cabecera y uno con la cabecera pero sin líneas afirman lo mismo —de
  // ese mes no se sabe nada— y el segundo se colaba a cero.
  test('un mes cerrado del que no se guardó nada tampoco entra', () => {
    const r = serieDeMeses('2026-08', 3, '2026-08', FIJOS, [], [], [JUNIO, plan('2026-07', [])], [])
    expect(r.map(m => m.mes)).toEqual(['2026-06', '2026-08'])
  })

  // La guarda que impide que la regla esconda dinero de verdad: un mes que se
  // cerró sin plantilla pero en el que se apuntaron gastos sí tiene algo que
  // contar, y saltárselo los borraría de las estadísticas.
  test('pero si ese mes tiene apuntes, se queda', () => {
    const r = serieDeMeses('2026-08', 3, '2026-08', FIJOS, [], [], [JUNIO, plan('2026-07', [])], [
      gasto({ id: 'j', amount_cents: 20000, date: '2026-07-14' }),
    ])
    expect(r.map(m => m.mes)).toEqual(['2026-06', '2026-07', '2026-08'])
    expect(r[1]).toMatchObject({ mes: '2026-07', entra: 0, sale: 20000, queda: -20000 })
  })

  // Y un ingreso cuenta igual que un gasto: lo que decide es que haya pasado
  // algo, no en qué dirección.
  test('un ingreso suelto también lo sostiene', () => {
    const r = serieDeMeses('2026-08', 3, '2026-08', FIJOS, [], [], [JUNIO, plan('2026-07', [])], [
      ingreso({ id: 'i', amount_cents: 5000, date: '2026-07-02' }),
    ])
    expect(r.map(m => m.mes)).toContain('2026-07')
  })

  // El mes en curso vacío se queda: ahí no es que no se sepa, es que todavía no
  // ha pasado nada, que es otra cosa. Agosto está cerrado a cero y septiembre en
  // curso sin nada puesto.
  test('el mes en curso vacío no se salta, que es otra cosa', () => {
    const r = serieDeMeses('2026-09', 2, '2026-09', [], [], [], [plan('2026-08', [])], [])
    expect(r.map(m => m.mes)).toEqual(['2026-09'])
  })

  // Un mes cerrado con partidas pero sin fijos ni apuntes no está vacío: de ese
  // mes sí consta el plan que tuvo, aunque no moviera dinero.
  test('con partidas guardadas el mes no está vacío', () => {
    const conPartida = plan('2026-07', [
      linea({ id: 'p1', month: '2026-07', line: 'partida', name: 'Compra', amount_cents: 30000 }),
    ])
    const r = serieDeMeses('2026-08', 3, '2026-08', FIJOS, [], [], [JUNIO, conPartida], [])
    expect(r.map(m => m.mes)).toContain('2026-07')
  })

  test('sin nada que enseñar, la serie viene vacía', () => {
    expect(serieDeMeses('2026-08', 3, '2026-09', [], [], [], [], [])).toEqual([])
  })

  // La pantalla nunca pide un tramo que llegue al futuro, pero la función es
  // pura y se le puede pedir: una previsión de la plantilla al lado de meses que
  // ya pasaron no es una tendencia, es dos cosas distintas en el mismo dibujo.
  test('un mes que aún no ha llegado tampoco entra en la serie', () => {
    const r = serieDeMeses('2026-10', 3, '2026-08', FIJOS, [], [], [], [])
    expect(r.map(m => m.mes)).toEqual(['2026-08'])
  })

  test('la media de lo que queda sale de los meses que hay', () => {
    const r = serieDeMeses('2026-08', 3, '2026-08', FIJOS, [], [], [JUNIO, JULIO], [])
    // Junio 74.000, julio 74.000 y agosto 120.000.
    expect(mediaQueQueda(r)).toBe(89333)
  })

  // Este test decía lo contrario hasta el 14-09-2026: con julio cerrado y vacío
  // esperaba 64.667, o sea que el mes fantasma contaba en el divisor y bajaba la
  // media de todo el año. Era el bug, escrito como si fuera la regla.
  test('y un mes cerrado y vacío no cuenta en el divisor', () => {
    const r = serieDeMeses('2026-08', 3, '2026-08', FIJOS, [], [], [JUNIO, plan('2026-07', [])], [])
    expect(r).toHaveLength(2)
    // Junio 74.000 y agosto 120.000, entre dos y no entre tres.
    expect(mediaQueQueda(r)).toBe(97000)
  })

  test('sin meses no hay media', () => {
    expect(mediaQueQueda([])).toBe(0)
  })
})

test.describe('el reparto por partida de «en qué se va»', () => {
  const PARTIDAS = [
    budget({ id: 'b1', name: 'Compra', monthly_limit_cents: 40000 }),
    budget({ id: 'b2', name: 'Coche', sort_order: 1, monthly_limit_cents: 15000 }),
  ]
  const agosto = () => plantillaDelMes('2026-08', '2026-08', [], [], PARTIDAS, [])

  test('ordena de más a menos y calcula el porcentaje sobre el gasto del mes', () => {
    const r = repartoPorPartida(agosto(), [
      gasto({ id: 'g1', budget_id: 'b1', amount_cents: 6000 }),
      gasto({ id: 'g2', budget_id: 'b2', amount_cents: 2000 }),
      gasto({ id: 'g3', budget_id: 'b1', amount_cents: 2000 }),
    ], '2026-08')
    expect(r.map(t => [t.nombre, t.total, t.porcentaje])).toEqual([
      ['Compra', 8000, 80],
      ['Coche', 2000, 20],
    ])
  })

  // La mitad de lo que gasta una casa no cae en ninguna partida. Esconderlo
  // dejaría un desglose que no suma el mes.
  test('lo que no cuelga de ninguna partida entra como «Sin partida»', () => {
    const r = repartoPorPartida(agosto(), [
      gasto({ id: 'g1', budget_id: 'b1', amount_cents: 5000 }),
      gasto({ id: 'g2', budget_id: null, amount_cents: 5000 }),
    ], '2026-08')
    expect(r.map(t => t.nombre)).toEqual(['Compra', 'Sin partida'])
    expect(r.reduce((t, x) => t + x.total, 0)).toBe(10000)
  })

  test('una partida sin gasto no pinta porción', () => {
    const r = repartoPorPartida(agosto(), [gasto({ id: 'g', budget_id: 'b1', amount_cents: 100 })], '2026-08')
    expect(r.map(t => t.nombre)).toEqual(['Compra'])
  })

  test('un ingreso no se va a ninguna parte, así que no cuenta', () => {
    const r = repartoPorPartida(agosto(), [
      gasto({ id: 'g', budget_id: 'b1', amount_cents: 1000 }),
      ingreso({ id: 'i', amount_cents: 9000 }),
    ], '2026-08')
    expect(r).toHaveLength(1)
    expect(r[0].porcentaje).toBe(100)
  })

  // Doce filas dejan de ser un gráfico y son una lista, y las últimas serían
  // rayas de dos píxeles que no dicen nada.
  test('se corta en el máximo y el resto se junta en «Otras»', () => {
    const muchas = [1, 2, 3, 4, 5, 6, 7].map(n =>
      budget({ id: `b${n}`, name: `P${n}`, sort_order: n }))
    const gastos = [1, 2, 3, 4, 5, 6, 7].map(n =>
      gasto({ id: `g${n}`, budget_id: `b${n}`, amount_cents: (8 - n) * 1000 }))
    const r = repartoPorPartida(plantillaDelMes('2026-08', '2026-08', [], [], muchas, []), gastos, '2026-08', 5)
    expect(r).toHaveLength(6)
    expect(r[5].nombre).toBe('Otras')
    // 2.000 + 1.000 de las dos que se quedaron fuera.
    expect(r[5].total).toBe(3000)
  })

  // Si solo sobra una, se la llama por su nombre: «Otras» para una sola cosa es
  // esconder un dato que cabía.
  test('si solo sobra una, conserva su nombre', () => {
    const seis = [1, 2, 3, 4, 5, 6].map(n => budget({ id: `b${n}`, name: `P${n}`, sort_order: n }))
    const gastos = [1, 2, 3, 4, 5, 6].map(n =>
      gasto({ id: `g${n}`, budget_id: `b${n}`, amount_cents: (7 - n) * 1000 }))
    const r = repartoPorPartida(plantillaDelMes('2026-08', '2026-08', [], [], seis, []), gastos, '2026-08', 5)
    expect(r[5].nombre).toBe('P6')
  })

  test('sin gastos no hay reparto', () => {
    expect(repartoPorPartida(agosto(), [], '2026-08')).toEqual([])
  })
})

test.describe('repartoDelMes', () => {
  test('agrupa por quién pagó y deja la cuenta común como «De casa»', () => {
    const r = repartoDelMes([
      gasto({ id: 'g1', member_id: 'm1', amount_cents: 5000 }),
      gasto({ id: 'g2', member_id: 'm1', amount_cents: 1000 }),
      gasto({ id: 'g3', member_id: 'm2', amount_cents: 2000 }),
      gasto({ id: 'g4', member_id: null, amount_cents: 300 }),
    ], '2026-08', MIEMBROS, HIJOS)

    expect(r.map(a => [a.nombre, a.total])).toEqual([
      ['Omar', 6000],
      ['Sofía', 2000],
      ['De casa', 300],
    ])
    expect(r[0].color).toBe('#A8503A')
    // Lo de la cuenta común no es de nadie, así que no lleva color de persona.
    expect(r[2].color).toBeNull()
  })

  // Con los ingresos dentro, la línea diría "Omar 121.000" mezclando una nómina
  // con la compra, y dejaría de significar lo único que significa: quién ha ido
  // poniendo el dinero del día a día.
  test('los ingresos no entran en el reparto', () => {
    const r = repartoDelMes([
      gasto({ id: 'g1', member_id: 'm1', amount_cents: 5000 }),
      ingreso({ id: 'i1', member_id: 'm1', amount_cents: 120000 }),
    ], '2026-08', MIEMBROS, HIJOS)

    expect(r.map(a => [a.nombre, a.total])).toEqual([['Omar', 5000]])
  })
})

// ─── El día a día: buscar y agrupar (14-09-2026) ──────────────────────────────

test.describe('agrupar los apuntes', () => {
  test('por días, con lo que se fue y lo que entró en cada uno', () => {
    const dias = agrupaApuntesPorDia(apuntesDelMes([
      gasto({ id: 'g1', date: '2026-08-15', amount_cents: 4000 }),
      gasto({ id: 'g2', date: '2026-08-15', amount_cents: 2500 }),
      gasto({ id: 'g3', date: '2026-08-03', amount_cents: 1000 }),
    ], '2026-08'))

    expect(dias.map(d => [d.clave, d.apuntes.length, d.gastado])).toEqual([
      ['2026-08-15', 2, 6500],
      ['2026-08-03', 1, 1000],
    ])
  })

  test('lo que entra y lo que sale van por separado, sin restarse', () => {
    // Un día con una devolución de 40 € y una compra de 40 € no es un día en el
    // que no pasó nada.
    const [dia] = agrupaApuntesPorDia([
      gasto({ id: 'g1', date: '2026-08-15', amount_cents: 4000 }),
      ingreso({ id: 'i1', date: '2026-08-15', amount_cents: 4000 }),
    ])
    expect([dia.gastado, dia.ingresado]).toEqual([4000, 4000])
  })

  test('agrupar no reordena: los días salen como venían', () => {
    const dias = agrupaApuntesPorDia([
      gasto({ id: 'g1', date: '2026-08-03' }),
      gasto({ id: 'g2', date: '2026-08-15' }),
      gasto({ id: 'g3', date: '2026-08-03' }),
    ])
    // El 3 se vio primero, así que va primero, y el segundo apunte suyo se le
    // junta aunque llegara detrás del día 15.
    expect(dias.map(d => d.clave)).toEqual(['2026-08-03', '2026-08-15'])
    expect(dias[0].apuntes.length).toBe(2)
  })

  test('por meses, que es como se leen los resultados de una búsqueda', () => {
    const meses = agrupaApuntesPorMes([
      gasto({ id: 'g1', date: '2026-09-02' }),
      gasto({ id: 'g2', date: '2026-08-30' }),
      gasto({ id: 'g3', date: '2026-08-01' }),
    ])
    expect(meses.map(m => [m.clave, m.apuntes.length])).toEqual([
      ['2026-09', 1],
      ['2026-08', 2],
    ])
  })
})

test.describe('buscar apuntes', () => {
  const PARTIDAS = [budget({ id: 'b1', name: 'Salud' })]
  const APUNTES = [
    gasto({ id: 'g1', date: '2026-09-10', description: 'Dentista', budget_id: null }),
    gasto({ id: 'g2', date: '2026-07-04', description: 'Farmacia', budget_id: 'b1' }),
    gasto({ id: 'g3', date: '2026-08-20', description: 'Compra semanal', budget_id: null }),
  ]

  test('cruza los meses: no busca solo en el que se esté mirando', () => {
    // Es la razón de ser del buscador. Julio y septiembre en la misma respuesta.
    const r = buscaApuntes(APUNTES, PARTIDAS, 'a')
    expect(r.map(e => e.id).sort()).toEqual(['g1', 'g2', 'g3'])
  })

  test('sin tildes y sin mayúsculas', () => {
    expect(buscaApuntes(
      [gasto({ id: 'g1', description: 'Óptica' })], [], 'optica',
    ).map(e => e.id)).toEqual(['g1'])
  })

  test('encuentra también por el nombre de la partida', () => {
    // Unos se acuerdan de «farmacia» y otros de «salud».
    expect(buscaApuntes(APUNTES, PARTIDAS, 'salud').map(e => e.id)).toEqual(['g2'])
  })

  test('sin consulta devuelve la lista vacía, no todo', () => {
    // Quien llama pinta el mes normal mientras no haya nada escrito; devolver los
    // mil apuntes de la casa sería prestarse a que alguien los pinte.
    expect(buscaApuntes(APUNTES, PARTIDAS, '')).toEqual([])
    expect(buscaApuntes(APUNTES, PARTIDAS, '   ')).toEqual([])
  })

  test('lo encontrado sale de lo más reciente a lo más antiguo', () => {
    expect(buscaApuntes(APUNTES, PARTIDAS, 'a').map(e => e.date)).toEqual([
      '2026-09-10', '2026-08-20', '2026-07-04',
    ])
  })

  test('un apunte sin descripción no rompe la búsqueda', () => {
    expect(buscaApuntes([gasto({ id: 'g1', description: null })], [], 'x')).toEqual([])
  })
})

test.describe('lo que ya se ha apuntado otras veces', () => {
  test('solo lo que se repite, y de más veces a menos', () => {
    const s = descripcionesFrecuentes([
      gasto({ id: 'g1', date: '2026-09-01', description: 'Compra semanal' }),
      gasto({ id: 'g2', date: '2026-09-08', description: 'Compra semanal' }),
      gasto({ id: 'g3', date: '2026-09-09', description: 'Gasolina' }),
      gasto({ id: 'g4', date: '2026-09-10', description: 'Gasolina' }),
      gasto({ id: 'g5', date: '2026-09-11', description: 'Gasolina' }),
      // Una sola vez: eso es el historial, no una sugerencia.
      gasto({ id: 'g6', date: '2026-09-12', description: 'Cortapelos' }),
    ], 'gasto')

    expect(s.map(x => x.texto)).toEqual(['Gasolina', 'Compra semanal'])
  })

  test('cada una se lleva la partida de la última vez', () => {
    const s = descripcionesFrecuentes([
      gasto({ id: 'g1', date: '2026-08-01', description: 'Gasolina', budget_id: null }),
      gasto({ id: 'g2', date: '2026-09-01', description: 'Gasolina', budget_id: 'b9' }),
    ], 'gasto')
    expect(s).toEqual([{ texto: 'Gasolina', budgetId: 'b9' }])
  })

  test('las mayúsculas y las tildes no parten una sugerencia en dos', () => {
    const s = descripcionesFrecuentes([
      gasto({ id: 'g1', date: '2026-08-01', description: 'farmacia' }),
      gasto({ id: 'g2', date: '2026-09-01', description: 'Farmacia' }),
    ], 'gasto')
    // Una sola, y con el texto de la última vez: es el que se está usando ahora.
    expect(s.map(x => x.texto)).toEqual(['Farmacia'])
  })

  test('los ingresos no se mezclan con los gastos', () => {
    const apuntes = [
      gasto({ id: 'g1', date: '2026-08-01', description: 'Compra' }),
      gasto({ id: 'g2', date: '2026-08-02', description: 'Compra' }),
      ingreso({ id: 'i1', date: '2026-08-03', description: 'Devolución' }),
      ingreso({ id: 'i2', date: '2026-08-04', description: 'Devolución' }),
    ]
    expect(descripcionesFrecuentes(apuntes, 'gasto').map(x => x.texto)).toEqual(['Compra'])
    expect(descripcionesFrecuentes(apuntes, 'ingreso').map(x => x.texto)).toEqual(['Devolución'])
  })

  test('lo que no se escribió no se sugiere', () => {
    const s = descripcionesFrecuentes([
      gasto({ id: 'g1', description: null }),
      gasto({ id: 'g2', description: '   ' }),
    ], 'gasto')
    expect(s).toEqual([])
  })

  test('no pasa del tope', () => {
    const muchas = Array.from({ length: 20 }, (_, i) => [
      gasto({ id: `a${i}`, date: '2026-08-01', description: `Cosa ${i}` }),
      gasto({ id: `b${i}`, date: '2026-08-02', description: `Cosa ${i}` }),
    ]).flat()
    expect(descripcionesFrecuentes(muchas, 'gasto').length).toBe(6)
    expect(descripcionesFrecuentes(muchas, 'gasto', 3).length).toBe(3)
  })
})

test.describe('las partidas del formulario, por uso', () => {
  const PARTIDAS = [
    budget({ id: 'b1', name: 'Compra', sort_order: 0 }),
    budget({ id: 'b2', name: 'Ocio', sort_order: 1 }),
    budget({ id: 'b3', name: 'Coche', sort_order: 2 }),
  ]

  test('la más usada primero, aunque esté la última en «Fijos»', () => {
    const orden = partidasPorUso(PARTIDAS, [
      gasto({ id: 'g1', budget_id: 'b3' }),
      gasto({ id: 'g2', budget_id: 'b3' }),
      gasto({ id: 'g3', budget_id: 'b2' }),
    ])
    expect(orden.map(b => b.id)).toEqual(['b3', 'b2', 'b1'])
  })

  test('sin historia, el orden de siempre', () => {
    expect(partidasPorUso(PARTIDAS, []).map(b => b.id)).toEqual(['b1', 'b2', 'b3'])
  })

  test('las que nunca se han usado se quedan detrás en su orden', () => {
    const orden = partidasPorUso(PARTIDAS, [gasto({ id: 'g1', budget_id: 'b3' })])
    expect(orden.map(b => b.id)).toEqual(['b3', 'b1', 'b2'])
  })

  test('los ingresos y lo que no cuelga de una partida no cuentan', () => {
    const orden = partidasPorUso(PARTIDAS, [
      ingreso({ id: 'i1', budget_id: null }),
      gasto({ id: 'g1', budget_id: null }),
      gasto({ id: 'g2', budget_id: 'b2' }),
    ])
    expect(orden[0].id).toBe('b2')
  })
})

// La regla que le da historia a Finanzas entera. Vivía dentro de `StoreProvider`,
// donde no se podía probar (14-09-2026).
test.describe('cerrar el mes pasado', () => {
  test('si falta, se cierra', () => {
    expect(debeCerrarseElMesPasado('2026-09-13', '2026-01-01T00:00:00Z', [])).toBe(true)
  })

  test('si ya está, no: es lo que pasa treinta días de cada treinta y uno', () => {
    expect(debeCerrarseElMesPasado('2026-09-13', '2026-01-01T00:00:00Z', [
      plan('2026-08', []),
    ])).toBe(false)
  })

  test('no se le inventa un pasado a una familia recién creada', () => {
    expect(debeCerrarseElMesPasado('2026-09-13', '2026-09-13T10:00:00Z', [])).toBe(false)
  })

  test('el mes en que nació la familia sí se cierra', () => {
    // Nació en agosto y estamos en septiembre: agosto lo vivió entero o en parte,
    // y es lo que se guarda.
    expect(debeCerrarseElMesPasado('2026-09-01', '2026-08-20T10:00:00Z', [])).toBe(true)
  })

  test('el plan de otro mes no cuenta como el del mes pasado', () => {
    expect(debeCerrarseElMesPasado('2026-09-13', '2026-01-01T00:00:00Z', [
      plan('2026-07', []),
    ])).toBe(true)
  })

  test('en enero mira a diciembre del año anterior', () => {
    expect(debeCerrarseElMesPasado('2027-01-04', '2026-01-01T00:00:00Z', [])).toBe(true)
    expect(debeCerrarseElMesPasado('2027-01-04', '2026-01-01T00:00:00Z', [
      plan('2026-12', []),
    ])).toBe(false)
  })
})
