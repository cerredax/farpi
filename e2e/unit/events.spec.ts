import { test, expect } from '@playwright/test'
import { initDraft } from '@/components/calendar/useEventSheet'
import { agruparPlanesPorDia, antelacionDelAviso, borradorDeEvento, daysBetween, eventoYaPasado, eventCoversDay, eventTitleOr, familyAbsenceEdges, familyAbsenceKind, franjasDeAusencia, isAbsence, isHoliday, isPersonAvailableOnDay, isPersonOffOnDay, isPlan, isRangeKind, isRestDay, isVacation, partirPlanesProximos, planYaPasado, siguientePlan, topeDeFranjas, vacationEdges, vacationLength } from '@/lib/events'
import { marcasDelDia } from '@/components/calendar/DayActivity'
import type { FamilyMember } from '@/types'
import { event } from './fixtures'

// Antes de las vacaciones, el calendario daba por hecho que un evento vivía en
// un solo día. Estas reglas son las que permiten que ocupe un tramo.

test.describe('eventCoversDay', () => {
  test('un evento de un día solo cubre ese día', () => {
    const e = event({ start_at: '2026-08-10T10:00:00' })
    expect(eventCoversDay(e, '2026-08-10')).toBe(true)
    expect(eventCoversDay(e, '2026-08-09')).toBe(false)
    expect(eventCoversDay(e, '2026-08-11')).toBe(false)
  })

  test('un evento con hora de fin sigue siendo de un solo día', () => {
    const e = event({ start_at: '2026-08-10T10:00:00', end_at: '2026-08-10T12:00:00' })
    expect(eventCoversDay(e, '2026-08-10')).toBe(true)
    expect(eventCoversDay(e, '2026-08-11')).toBe(false)
  })

  test('unas vacaciones cubren todos los días del rango, extremos incluidos', () => {
    const v = event({ kind: 'vacaciones', all_day: true, start_at: '2026-08-10T00:00:00', end_at: '2026-08-16T23:59:00' })
    for (const d of ['2026-08-10', '2026-08-13', '2026-08-16']) {
      expect(eventCoversDay(v, d), d).toBe(true)
    }
    expect(eventCoversDay(v, '2026-08-09')).toBe(false)
    expect(eventCoversDay(v, '2026-08-17')).toBe(false)
  })

  test('acepta tanto Date como cadena', () => {
    const v = event({ kind: 'vacaciones', start_at: '2026-08-10T00:00:00', end_at: '2026-08-16T23:59:00' })
    expect(eventCoversDay(v, new Date(2026, 7, 13))).toBe(true)
    expect(eventCoversDay(v, new Date(2026, 7, 20))).toBe(false)
  })

  test('cruza el cambio de mes', () => {
    const v = event({ kind: 'vacaciones', start_at: '2026-08-28T00:00:00', end_at: '2026-09-04T23:59:00' })
    expect(eventCoversDay(v, '2026-08-31')).toBe(true)
    expect(eventCoversDay(v, '2026-09-01')).toBe(true)
  })
})

test('daysBetween cuenta los dos extremos y protege el rango inválido', () => {
  expect(daysBetween('2026-08-10', '2026-08-16')).toBe(7)
  expect(daysBetween('2026-08-10', '2026-08-10')).toBe(1)
  // Rango al revés o incompleto: cero, para que el formulario no muestre basura.
  expect(daysBetween('2026-08-16', '2026-08-10')).toBe(0)
  expect(daysBetween('2026-08-10', '')).toBe(0)
  expect(daysBetween('', '2026-08-16')).toBe(0)
})

test('vacationLength cuenta el primer y el último día', () => {
  const v = event({ kind: 'vacaciones', start_at: '2026-08-10T00:00:00', end_at: '2026-08-16T23:59:00' })
  expect(vacationLength(v)).toBe(7)
  const uno = event({ kind: 'vacaciones', start_at: '2026-08-10T00:00:00', end_at: '2026-08-10T23:59:00' })
  expect(vacationLength(uno)).toBe(1)
})

test('vacationEdges distingue el primer y el último día del tramo', () => {
  const v = event({ kind: 'vacaciones', start_at: '2026-08-10T00:00:00', end_at: '2026-08-16T23:59:00' })
  expect(vacationEdges(v, '2026-08-10')).toEqual({ primero: true, ultimo: false })
  expect(vacationEdges(v, '2026-08-13')).toEqual({ primero: false, ultimo: false })
  expect(vacationEdges(v, '2026-08-16')).toEqual({ primero: false, ultimo: true })
})

test('isVacation distingue el tipo', () => {
  expect(isVacation(event({ kind: 'vacaciones' }))).toBe(true)
  expect(isVacation(event())).toBe(false)
})

test('un descanso cubre todos los días del rango y se reconoce por tipo', () => {
  const descanso = event({ kind: 'descanso', all_day: true, start_at: '2026-08-10T00:00:00', end_at: '2026-08-12T23:59:00' })
  expect(isRestDay(descanso)).toBe(true)
  expect(eventCoversDay(descanso, '2026-08-10')).toBe(true)
  expect(eventCoversDay(descanso, '2026-08-11')).toBe(true)
  expect(eventCoversDay(descanso, '2026-08-12')).toBe(true)
  expect(eventCoversDay(descanso, '2026-08-13')).toBe(false)
})

test('la disponibilidad dice si puedes contar con una persona ese día', () => {
  const descanso = event({
    kind: 'descanso',
    member_id: 'm1',
    child_id: null,
    start_at: '2026-08-10T00:00:00',
    end_at: '2026-08-12T23:59:00',
  })

  expect(isPersonOffOnDay([descanso], { child_id: null, member_id: 'm1' }, '2026-08-11')).toBe(true)
  expect(isPersonAvailableOnDay([descanso], { child_id: null, member_id: 'm1' }, '2026-08-13')).toBe(true)
  expect(isPersonAvailableOnDay([descanso], { child_id: null, member_id: 'm2' }, '2026-08-11')).toBe(true)
})

// El formulario no pide título en vacaciones ni en descansos, pero `title` no es
// nullable en la base y la franja del calendario lo enseña.
// Vacaciones y descansos son lo mismo para el calendario: quién no está. De ahí
// que compartan el tinte del día y el bloque de "Vacaciones y descansos".

test.describe('isAbsence', () => {
  test('vacaciones y descansos cuentan; un plan no', () => {
    expect(isAbsence(event({ kind: 'vacaciones' }))).toBe(true)
    expect(isAbsence(event({ kind: 'descanso' }))).toBe(true)
    expect(isAbsence(event({ kind: 'evento' }))).toBe(false)
  })
})

test.describe('eventTitleOr', () => {
  test('pone el nombre del tipo cuando no hay título', () => {
    expect(eventTitleOr('vacaciones', '')).toBe('Vacaciones')
    expect(eventTitleOr('descanso', '   ')).toBe('Descanso')
  })

  test('respeta el título que se haya escrito', () => {
    expect(eventTitleOr('vacaciones', 'Playa con los abuelos')).toBe('Playa con los abuelos')
    expect(eventTitleOr('descanso', 'Turno de noche')).toBe('Turno de noche')
  })

  test('recorta los espacios de los lados', () => {
    expect(eventTitleOr('vacaciones', '  Asturias  ')).toBe('Asturias')
  })

  // Un plan sí necesita nombre y el validador lo exige antes de llegar aquí:
  // esta función no se lo inventa.
  test('a un plan sin título no le pone nada', () => {
    expect(eventTitleOr('evento', '')).toBe('')
  })
})

// Un festivo es la cuarta cara de `kind`, y la que no es de nadie: dice que ese
// día no hay trabajo ni colegio, no quién falta. De ahí que se quede fuera de
// `isAbsence` —que responde "¿con quién no puedo contar?"— y dentro de
// `isRangeKind`, porque un puente son dos o tres días seguidos.
test('un festivo ocupa días completos pero no es una ausencia', () => {
  const festivo = event({ kind: 'festivo', all_day: true, start_at: '2026-12-06T00:00:00', end_at: '2026-12-08T23:59:00' })
  expect(isHoliday(festivo)).toBe(true)
  expect(isAbsence(festivo)).toBe(false)
  expect(isVacation(festivo)).toBe(false)
  expect(isRestDay(festivo)).toBe(false)
  expect(eventCoversDay(festivo, '2026-12-07')).toBe(true)
  expect(eventCoversDay(festivo, '2026-12-09')).toBe(false)
})

test('los tres tipos de rango piden día final; un plan no', () => {
  expect(isRangeKind('vacaciones')).toBe(true)
  expect(isRangeKind('descanso')).toBe(true)
  expect(isRangeKind('festivo')).toBe(true)
  expect(isRangeKind('evento')).toBe(false)
})

// Sin título escrito, cada tipo se guarda con el suyo. Un plan no: ahí el título
// es obligatorio y lo exige el validador.
test('un festivo sin título se guarda como "Festivo"', () => {
  expect(eventTitleOr('festivo', '   ')).toBe('Festivo')
  expect(eventTitleOr('festivo', 'Hispanidad')).toBe('Hispanidad')
  expect(eventTitleOr('evento', '   ')).toBe('')
})

// El borrador con el que abre el sheet al editar. Aquí vivió un fallo que la
// suite de navegador no podía ver: el mock guarda la hora de pared tal cual
// ("2026-08-17T00:00:00") y Supabase, que usa timestamptz, devuelve el instante
// en UTC ("2026-08-16T22:00:00+00:00"). Cortando la cadena por el día, lo primero
// funciona y lo segundo devuelve el día anterior en cualquier zona al este de
// Greenwich. Editar unas vacaciones del 17 abría el formulario en el 16.
test.describe('initDraft: la fecha de un evento guardado', () => {
  // Se construye el instante desde una fecha local, así la comprobación vale en
  // cualquier zona horaria y no solo en la de quien la escribió.
  function comoLoGuardaSupabase(anio: number, mes: number, dia: number): string {
    return new Date(anio, mes - 1, dia, 0, 0, 0).toISOString()
  }

  test('un evento de todo el día vuelve a su día, no al anterior', () => {
    const guardado = event({
      kind: 'vacaciones',
      all_day: true,
      start_at: comoLoGuardaSupabase(2026, 8, 17),
      end_at: comoLoGuardaSupabase(2026, 8, 21),
    })
    const draft = initDraft('edit', guardado, undefined)
    expect(draft.date).toBe('2026-08-17')
    expect(draft.end_date).toBe('2026-08-21')
  })

  test('un plan con hora también conserva su día', () => {
    const guardado = event({
      kind: 'evento',
      all_day: false,
      start_at: new Date(2026, 0, 1, 9, 30).toISOString(),
      end_at: null,
    })
    expect(initDraft('edit', guardado, undefined).date).toBe('2026-01-01')
  })
})

// Pulsar un hueco del eje de horas abre el formulario con esa hora puesta: el
// hueco ya dice cuál es y volver a pedirla era el paso que sobraba de crear algo
// desde la vista Día o Semana. Desde el resto de sitios —el `+` de la cabecera,
// la agenda, la rejilla del mes— no hay franja que leer y la hora sigue vacía.
test.describe('initDraft: la hora de la franja pulsada', () => {
  test('la franja pulsada llega al formulario como hora de inicio', () => {
    const draft = initDraft('create', null, new Date(2026, 7, 28), '17:00')
    expect(draft.date).toBe('2026-08-28')
    expect(draft.start_time).toBe('17:00')
    expect(draft.all_day).toBe(false)
    // La de fin se deja en blanco: la franja dice cuándo empieza, no cuánto dura.
    expect(draft.end_time).toBe('')
  })

  test('sin franja pulsada la hora se queda vacía', () => {
    expect(initDraft('create', null, new Date(2026, 7, 28)).start_time).toBe('')
  })
})

// `isPlan` es la regla única de "esto es un plan del día". Estuvo escrita de
// cuatro maneras por la app y dos de ellas solo apartaban las vacaciones, así
// que el descanso y el festivo se colaban en Inicio y en el aviso de las siete.
// Este test es el que hace que no puedan volver a separarse.
test.describe('isPlan', () => {
  test('un evento es un plan', () => {
    expect(isPlan(event({ kind: 'evento' }))).toBe(true)
  })

  test('lo que ocupa un rango no lo es: no dice qué hay que hacer hoy', () => {
    expect(isPlan(event({ kind: 'vacaciones' }))).toBe(false)
    expect(isPlan(event({ kind: 'descanso' }))).toBe(false)
    expect(isPlan(event({ kind: 'festivo' }))).toBe(false)
  })

  test('es exactamente lo contrario de `isRangeKind`, para que no se separen', () => {
    for (const kind of ['evento', 'vacaciones', 'descanso', 'festivo'] as const) {
      expect(isPlan(event({ kind }))).toBe(!isRangeKind(kind))
    }
  })
})

// Lo que permite que la tarjeta de Inicio distinga lo que ya pasó de lo que
// queda del día. Antes todo se leía igual a cualquier hora.
test.describe('planYaPasado', () => {
  const ahora = new Date('2026-08-10T15:00:00')

  test('lo de esta mañana ha pasado y lo de esta noche no', () => {
    expect(planYaPasado(event({ start_at: '2026-08-10T09:00:00' }), ahora)).toBe(true)
    expect(planYaPasado(event({ start_at: '2026-08-10T21:00:00' }), ahora)).toBe(false)
  })

  test('lo que está ocurriendo no ha pasado: manda la hora de fin', () => {
    const comida = event({ start_at: '2026-08-10T14:00:00', end_at: '2026-08-10T16:00:00' })
    expect(planYaPasado(comida, ahora)).toBe(false)
  })

  test('lo de todo el día nunca ha pasado: no tiene hora que comparar', () => {
    const e = event({ all_day: true, start_at: '2026-08-10T00:00:00' })
    expect(planYaPasado(e, ahora)).toBe(false)
  })
})

test.describe('siguientePlan', () => {
  const ahora = new Date('2026-08-10T15:00:00')

  test('el más cercano de los que quedan, venga como venga la lista', () => {
    const planes = [
      event({ title: 'cena',     start_at: '2026-08-10T21:00:00' }),
      event({ title: 'desayuno', start_at: '2026-08-10T09:00:00' }),
      event({ title: 'dentista', start_at: '2026-08-10T17:00:00' }),
    ]
    expect(siguientePlan(planes, ahora)?.title).toBe('dentista')
  })

  test('a última hora ya no queda ninguno, y eso también se dice', () => {
    const planes = [event({ start_at: '2026-08-10T09:00:00' })]
    expect(siguientePlan(planes, ahora)).toBeNull()
  })

  test('lo de todo el día no es el siguiente de nada', () => {
    const planes = [
      event({ title: 'huelga', all_day: true, start_at: '2026-08-10T00:00:00' }),
      event({ title: 'cena',   start_at: '2026-08-10T21:00:00' }),
    ]
    expect(siguientePlan(planes, ahora)?.title).toBe('cena')
  })

  test('sin planes, nada', () => {
    expect(siguientePlan([], ahora)).toBeNull()
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// Cuando no queda nadie: la celda del mes deja de pintar una franja por persona
// y pinta una sola en el amarillo de la casa. Estas son las reglas que deciden
// cuándo, y son de las que más fácil se rompen al tocar la pantalla.
// ─────────────────────────────────────────────────────────────────────────────

function miembro(id: string): FamilyMember {
  return { id, family_id: 'f1', user_id: id, display_name: id, avatar_url: null, color: null, role: 'member', created_at: '' }
}

const DOS = [miembro('m1'), miembro('m2')]
const TRES = [...DOS, miembro('m3')]

function ausencia(member_id: string, desde: string, hasta: string, kind: 'vacaciones' | 'descanso' = 'vacaciones') {
  return event({ kind, all_day: true, member_id, start_at: `${desde}T00:00:00`, end_at: `${hasta}T23:59:00` })
}

test.describe('familyAbsenceKind', () => {
  test('con todos los adultos fuera por lo mismo, el día es de la familia', () => {
    const events = [ausencia('m1', '2026-08-10', '2026-08-14'), ausencia('m2', '2026-08-10', '2026-08-14')]
    expect(familyAbsenceKind(events, DOS, '2026-08-12')).toBe('vacaciones')
  })

  test('con uno solo fuera, no', () => {
    const events = [ausencia('m1', '2026-08-10', '2026-08-14')]
    expect(familyAbsenceKind(events, DOS, '2026-08-12')).toBeNull()
  })

  // El caso que motivó todo esto: con tres adultos la celda solo pinta dos
  // franjas, así que la tercera persona no se veía. Ahora es una sola.
  test('con tres adultos también, que es donde la celda se quedaba corta', () => {
    const events = TRES.map(m => ausencia(m.id, '2026-08-10', '2026-08-14'))
    expect(familyAbsenceKind(events, TRES, '2026-08-12')).toBe('vacaciones')
  })

  test('mezclar vacaciones y descanso no es una ausencia de la familia', () => {
    const events = [
      ausencia('m1', '2026-08-10', '2026-08-14', 'vacaciones'),
      ausencia('m2', '2026-08-10', '2026-08-14', 'descanso'),
    ]
    expect(familyAbsenceKind(events, DOS, '2026-08-12')).toBeNull()
  })

  test('un descanso de todos sí lo es, y se dice que es descanso', () => {
    const events = DOS.map(m => ausencia(m.id, '2026-08-12', '2026-08-12', 'descanso'))
    expect(familyAbsenceKind(events, DOS, '2026-08-12')).toBe('descanso')
  })

  // Con un solo adulto, "todos los adultos" es él: el amarillo diría "de la
  // casa" cuando sigue siendo de una persona.
  test('una familia de un solo adulto nunca tiene ausencia familiar', () => {
    const uno = [miembro('m1')]
    expect(familyAbsenceKind([ausencia('m1', '2026-08-10', '2026-08-14')], uno, '2026-08-12')).toBeNull()
  })

  // Los adultos sin cuenta y los hijos no entran en la cuenta: la regla mira
  // `members`, que es la lista de quien tiene acceso a la app.
  test('las vacaciones de un hijo no cuentan ni estorban', () => {
    const events = [
      ...DOS.map(m => ausencia(m.id, '2026-08-10', '2026-08-14')),
      event({ kind: 'vacaciones', all_day: true, child_id: 'c1', start_at: '2026-08-12T00:00:00', end_at: '2026-08-12T23:59:00' }),
    ]
    expect(familyAbsenceKind(events, DOS, '2026-08-12')).toBe('vacaciones')
  })

  test('fuera del solape de los dos tramos, no', () => {
    const events = [ausencia('m1', '2026-08-10', '2026-08-14'), ausencia('m2', '2026-08-12', '2026-08-20')]
    expect(familyAbsenceKind(events, DOS, '2026-08-11')).toBeNull()
    expect(familyAbsenceKind(events, DOS, '2026-08-13')).toBe('vacaciones')
    expect(familyAbsenceKind(events, DOS, '2026-08-15')).toBeNull()
  })
})

// El reparto de franjas de un día de la rejilla: la de la casa, y las que la de
// la casa no dice. Nace del fallo del 12-09-2026 —con los dos adultos de
// descanso, el de la abuela desaparecía del calendario—.
test.describe('franjasDeAusencia', () => {
  const abuela = (dia: string, kind: 'vacaciones' | 'descanso' = 'descanso') =>
    event({ kind, all_day: true, child_id: 'a1', start_at: `${dia}T00:00:00`, end_at: `${dia}T23:59:00` })

  test('sin ausencia de la casa se pintan todas, vacaciones primero', () => {
    const delDia = [ausencia('m1', '2026-08-12', '2026-08-12', 'descanso'), abuela('2026-08-12', 'vacaciones')]
    expect(franjasDeAusencia(delDia, null).map(e => e.kind)).toEqual(['vacaciones', 'descanso'])
  })

  // El caso del fallo: el amarillo habla por los adultos con cuenta, no por la
  // abuela, que va por `child_id` y nunca entró en esa cuenta.
  test('con la casa entera de descanso, el de quien no tiene cuenta se queda', () => {
    const delDia = [
      ausencia('m1', '2026-08-12', '2026-08-12', 'descanso'),
      ausencia('m2', '2026-08-12', '2026-08-12', 'descanso'),
      abuela('2026-08-12'),
    ]
    const sueltas = franjasDeAusencia(delDia, 'descanso')
    expect(sueltas).toHaveLength(1)
    expect(sueltas[0].child_id).toBe('a1')
  })

  // Colapsa un tipo, no a la persona: unas vacaciones de un adulto con cuenta el
  // día en que la casa descansa siguen siendo algo que el amarillo no dice.
  test('solo se calla lo que la franja de la casa dice, y del mismo tipo', () => {
    const delDia = [
      ausencia('m1', '2026-08-12', '2026-08-12', 'descanso'),
      ausencia('m2', '2026-08-12', '2026-08-12', 'descanso'),
      ausencia('m3', '2026-08-12', '2026-08-12', 'vacaciones'),
    ]
    expect(franjasDeAusencia(delDia, 'descanso').map(e => e.member_id)).toEqual(['m3'])
  })

  test('las devuelve todas, sin recortar: el tope lo aplica quien pinta', () => {
    const delDia = [abuela('2026-08-12'), abuela('2026-08-12'), abuela('2026-08-12')]
    expect(franjasDeAusencia(delDia, null)).toHaveLength(3)
  })

  // La de la casa ocupa una de las dos, o el día con menos que contar sería el
  // más alto de la fila.
  test('con la casa fuera solo cabe una más', () => {
    expect(topeDeFranjas('descanso')).toBe(1)
    expect(topeDeFranjas(null)).toBe(2)
  })
})

test.describe('familyAbsenceEdges', () => {
  // El tramo lo forman las vacaciones de varias personas, que empiezan y acaban
  // cada una por su lado: los extremos son los del solape, no los de un evento.
  test('redondea solo donde el solape empieza y acaba', () => {
    const events = [ausencia('m1', '2026-08-10', '2026-08-14'), ausencia('m2', '2026-08-12', '2026-08-20')]
    expect(familyAbsenceEdges(events, DOS, '2026-08-12')).toEqual({ primero: true, ultimo: false })
    expect(familyAbsenceEdges(events, DOS, '2026-08-13')).toEqual({ primero: false, ultimo: false })
    expect(familyAbsenceEdges(events, DOS, '2026-08-14')).toEqual({ primero: false, ultimo: true })
  })

  test('un solo día se cierra por los dos lados', () => {
    const events = DOS.map(m => ausencia(m.id, '2026-08-12', '2026-08-12'))
    expect(familyAbsenceEdges(events, DOS, '2026-08-12')).toEqual({ primero: true, ultimo: true })
  })

  // La razón por la que los huecos de fuera de mes también colapsan: si el 31 y
  // el 1 son los dos de la casa, el tramo no se puede partir en la frontera.
  test('el tramo cruza el cambio de mes sin partirse', () => {
    const events = DOS.map(m => ausencia(m.id, '2026-08-28', '2026-09-04'))
    expect(familyAbsenceEdges(events, DOS, '2026-08-31')).toEqual({ primero: false, ultimo: false })
    expect(familyAbsenceEdges(events, DOS, '2026-09-01')).toEqual({ primero: false, ultimo: false })
  })
})

// Inicio parte lo que viene en tres cajas: mañana, lo que queda de semana y la
// que viene. Los cortes son por día natural y por domingo, no por horas.
test.describe('partirPlanesProximos', () => {
  const HOY = new Date(2026, 8, 8, 18, 0) // martes 8 de septiembre de 2026, por la tarde

  test('mañana va sola, el resto de la semana aparte y el lunes ya es la semana que viene', () => {
    const { manana, proximos, proximaSemana } = partirPlanesProximos([
      event({ title: 'manana', start_at: '2026-09-09T09:00:00' }),
      event({ title: 'pasado', start_at: '2026-09-10T21:00:00' }),
      event({ title: 'domingo', start_at: '2026-09-13T09:00:00' }),
      event({ title: 'lunes', start_at: '2026-09-14T09:00:00' }),
    ], HOY)
    expect(manana.map(e => e.title)).toEqual(['manana'])
    expect(proximos.map(e => e.title)).toEqual(['pasado', 'domingo'])
    expect(proximaSemana.map(e => e.title)).toEqual(['lunes'])
  })

  test('un plan de mañana a última hora sigue siendo de mañana', () => {
    const { manana, proximos } = partirPlanesProximos(
      [event({ start_at: '2026-09-09T23:30:00' })], HOY,
    )
    expect(manana).toHaveLength(1)
    expect(proximos).toHaveLength(0)
  })

  test('el límite de mañana cruza el cambio de mes', () => {
    const finDeMes = new Date(2026, 8, 30, 10, 0) // miércoles 30 de septiembre
    const { manana, proximos, proximaSemana } = partirPlanesProximos([
      event({ title: 'uno-de-octubre', start_at: '2026-10-01T09:00:00' }),
      event({ title: 'dos-de-octubre', start_at: '2026-10-02T09:00:00' }),
      event({ title: 'cinco-de-octubre', start_at: '2026-10-05T09:00:00' }),
    ], finDeMes)
    expect(manana.map(e => e.title)).toEqual(['uno-de-octubre'])
    expect(proximos.map(e => e.title)).toEqual(['dos-de-octubre'])
    expect(proximaSemana.map(e => e.title)).toEqual(['cinco-de-octubre'])
  })

  // En sábado y en domingo no queda semana en medio: lo de pasado mañana ya es de
  // la que viene, que es como se dice en casa. La caja del medio no se pinta.
  test('un sábado, la caja del medio se queda vacía', () => {
    const sabado = new Date(2026, 8, 12, 10, 0)
    const { manana, proximos, proximaSemana } = partirPlanesProximos([
      event({ title: 'domingo', start_at: '2026-09-13T09:00:00' }),
      event({ title: 'lunes', start_at: '2026-09-14T09:00:00' }),
    ], sabado)
    expect(manana.map(e => e.title)).toEqual(['domingo'])
    expect(proximos).toEqual([])
    expect(proximaSemana.map(e => e.title)).toEqual(['lunes'])
  })

  // El domingo es el último día de la semana, así que mañana ya cae fuera. Manda
  // "mañana": el lunes no se lee como "la semana que viene" cuando es mañana.
  test('un domingo, mañana gana al calendario', () => {
    const domingo = new Date(2026, 8, 13, 10, 0)
    const { manana, proximos, proximaSemana } = partirPlanesProximos([
      event({ title: 'lunes', start_at: '2026-09-14T09:00:00' }),
      event({ title: 'martes', start_at: '2026-09-15T09:00:00' }),
    ], domingo)
    expect(manana.map(e => e.title)).toEqual(['lunes'])
    expect(proximos).toEqual([])
    expect(proximaSemana.map(e => e.title)).toEqual(['martes'])
  })

  test('una semana entera en mañana deja las otras dos cajas vacías', () => {
    const { manana, proximos, proximaSemana } = partirPlanesProximos([
      event({ start_at: '2026-09-09T09:00:00' }),
      event({ start_at: '2026-09-09T18:00:00' }),
    ], HOY)
    expect(manana).toHaveLength(2)
    expect(proximos).toEqual([])
    expect(proximaSemana).toEqual([])
  })
})

// Dentro de cada caja, cada día es un bloque con su rótulo encima.
test.describe('agruparPlanesPorDia', () => {
  test('lo del mismo día va junto y en el orden en que llega', () => {
    const dias = agruparPlanesPorDia([
      event({ title: 'fútbol', start_at: '2026-09-10T17:00:00' }),
      event({ title: 'cena',   start_at: '2026-09-10T21:00:00' }),
      event({ title: 'médico', start_at: '2026-09-12T09:00:00' }),
    ])
    expect(dias.map(d => d.dia)).toEqual(['2026-09-10', '2026-09-12'])
    expect(dias[0].events.map(e => e.title)).toEqual(['fútbol', 'cena'])
    expect(dias[1].events.map(e => e.title)).toEqual(['médico'])
  })

  test('la hora no parte el día: un plan de las 23:00 es del mismo día que el de las 9:00', () => {
    const dias = agruparPlanesPorDia([
      event({ start_at: '2026-09-10T09:00:00' }),
      event({ start_at: '2026-09-10T23:00:00' }),
    ])
    expect(dias).toHaveLength(1)
  })

  test('sin planes no hay bloques', () => {
    expect(agruparPlanesPorDia([])).toEqual([])
  })
})

test.describe('antelacionDelAviso', () => {
  const plan = { kind: 'evento' as const, all_day: false }

  test('un plan con hora conserva la antelación pedida', () => {
    for (const minutos of [15, 30, 60, 1440]) {
      expect(antelacionDelAviso({ ...plan, remind_before_minutes: minutos })).toBe(minutos)
    }
  })

  test('sin aviso es sin aviso', () => {
    expect(antelacionDelAviso({ ...plan, remind_before_minutes: null })).toBeNull()
  })

  test('una antelación que no es de las cuatro se descarta', () => {
    expect(antelacionDelAviso({ ...plan, remind_before_minutes: 7 })).toBeNull()
    expect(antelacionDelAviso({ ...plan, remind_before_minutes: 0 })).toBeNull()
  })

  test('un evento de todo el día no avisa: no hay hora de la que restar', () => {
    expect(antelacionDelAviso({ kind: 'evento', all_day: true, remind_before_minutes: 30 })).toBeNull()
  })

  test('ni un cumpleaños ni unas vacaciones, aunque traigan una', () => {
    expect(antelacionDelAviso({ kind: 'cumple', all_day: false, remind_before_minutes: 30 })).toBeNull()
    expect(antelacionDelAviso({ kind: 'vacaciones', all_day: false, remind_before_minutes: 30 })).toBeNull()
  })
})

test.describe('eventoYaPasado', () => {
  // Horas de pared, sin zona: se interpretan en la del que ejecuta, igual que `ahora`.
  const a = (hora: string) => new Date(`2026-09-30T${hora}:00`)

  test('un plan con hora ha pasado cuando termina, no antes', () => {
    const comida = event({ start_at: '2026-09-30T14:00:00', end_at: '2026-09-30T16:00:00' })
    expect(eventoYaPasado(comida, a('13:00'))).toBe(false)
    // Por la mitad: es justo lo que está ocurriendo y no se apaga.
    expect(eventoYaPasado(comida, a('15:00'))).toBe(false)
    expect(eventoYaPasado(comida, a('16:01'))).toBe(true)
  })

  test('sin hora de fin dura lo que dibuja el eje de horas: 45 minutos', () => {
    const dentista = event({ start_at: '2026-09-30T10:00:00', end_at: null })
    expect(eventoYaPasado(dentista, a('10:01'))).toBe(false) // a las 10:01 sigue en la consulta
    expect(eventoYaPasado(dentista, a('10:44'))).toBe(false)
    expect(eventoYaPasado(dentista, a('10:46'))).toBe(true)
  })

  test('uno que aún no ha empezado no ha pasado', () => {
    expect(eventoYaPasado(event({ start_at: '2026-09-30T20:00:00' }), a('09:00'))).toBe(false)
  })

  test('un evento de todo el día ha pasado a partir del día siguiente, y hoy no', () => {
    const ayer = event({ all_day: true, start_at: '2026-09-29T00:00:00' })
    const hoy = event({ all_day: true, start_at: '2026-09-30T00:00:00' })
    const manana = event({ all_day: true, start_at: '2026-10-01T00:00:00' })
    expect(eventoYaPasado(ayer, a('00:05'))).toBe(true)
    expect(eventoYaPasado(hoy, a('23:59'))).toBe(false)
    expect(eventoYaPasado(manana, a('12:00'))).toBe(false)
  })

  test('un cumpleaños de ayer ha pasado, uno de hoy no', () => {
    expect(eventoYaPasado(event({ kind: 'cumple', all_day: true, start_at: '2026-09-29T00:00:00' }), a('12:00'))).toBe(true)
    expect(eventoYaPasado(event({ kind: 'cumple', all_day: true, start_at: '2026-09-30T00:00:00' }), a('12:00'))).toBe(false)
  })

  test('las ausencias no se apagan nunca, ni estando ya acabadas', () => {
    for (const kind of ['vacaciones', 'descanso', 'festivo'] as const) {
      const pasada = event({ kind, all_day: true, start_at: '2026-09-01T00:00:00', end_at: '2026-09-03T23:59:00' })
      expect(eventoYaPasado(pasada, a('12:00'))).toBe(false)
    }
  })

  test('cualquier evento de un día anterior a hoy ha pasado', () => {
    expect(eventoYaPasado(event({ start_at: '2026-09-15T23:30:00' }), a('00:10'))).toBe(true)
  })
})

test.describe('marcasDelDia y lo que ya ha pasado', () => {
  const miembros: FamilyMember[] = [
    { id: 'm1', family_id: 'f1', user_id: 'u1', display_name: 'Omar', avatar_url: null, color: '#A8503A', role: 'admin', created_at: '' },
  ]
  const ahora = new Date('2026-09-30T14:00:00')

  test('un punto de un plan que ya acabó sale apagado', () => {
    const marcas = marcasDelDia([event({ member_id: 'm1', start_at: '2026-09-30T09:00:00' })], [], miembros, [], ahora)
    expect(marcas).toHaveLength(1)
    expect(marcas[0].pasado).toBe(true)
  })

  test('uno que aún falta no se apaga', () => {
    const marcas = marcasDelDia([event({ member_id: 'm1', start_at: '2026-09-30T18:00:00' })], [], miembros, [], ahora)
    expect(marcas[0].pasado).toBe(false)
  })

  test('una marca por persona: si uno de sus planes falta, sigue viva aunque el otro haya acabado', () => {
    const marcas = marcasDelDia([
      event({ member_id: 'm1', start_at: '2026-09-30T09:00:00' }),
      event({ member_id: 'm1', start_at: '2026-09-30T19:00:00' }),
    ], [], miembros, [], ahora)
    expect(marcas).toHaveLength(1)
    expect(marcas[0].pasado).toBe(false)
  })

  test('si los dos han acabado, la marca sale apagada', () => {
    const marcas = marcasDelDia([
      event({ member_id: 'm1', start_at: '2026-09-30T08:00:00' }),
      event({ member_id: 'm1', start_at: '2026-09-30T10:00:00' }),
    ], [], miembros, [], ahora)
    expect(marcas[0].pasado).toBe(true)
  })

  test('un día anterior entero sale apagado', () => {
    const marcas = marcasDelDia([event({ member_id: 'm1', start_at: '2026-09-15T20:00:00' })], [], miembros, [], ahora)
    expect(marcas[0].pasado).toBe(true)
  })

  test('las vacaciones no cuentan como marca, pasadas o no', () => {
    const marcas = marcasDelDia([event({ kind: 'vacaciones', all_day: true, start_at: '2026-09-01T00:00:00', end_at: '2026-09-03T23:59:00' })], [], miembros, [], ahora)
    expect(marcas).toEqual([])
  })
})


// El «Deshacer» de un evento eliminado lo vuelve a crear desde este borrador, y el
// formulario de edición lo abre con el mismo: lo que se guardó tiene que volver
// entero, sin perder la hora, el aviso ni a quién iba.
test.describe('borradorDeEvento', () => {
  test('un plan con hora, aviso y persona vuelve con todo lo suyo', () => {
    const e = event({
      title: 'Dentista', description: 'Revisión', start_at: '2026-08-10T17:30:00', end_at: '2026-08-10T18:15:00',
      member_id: 'm1', remind_before_minutes: 30,
    })
    expect(borradorDeEvento(e)).toEqual({
      title: 'Dentista', description: 'Revisión', date: '2026-08-10', all_day: false,
      start_time: '17:30', end_time: '18:15', child_id: null, member_id: 'm1', kind: 'evento',
      end_date: '', birth_year: '', remind_before_minutes: 30,
    })
  })

  test('unas vacaciones conservan el último día y no llevan horas', () => {
    const v = event({ kind: 'vacaciones', all_day: true, start_at: '2026-08-10T00:00:00', end_at: '2026-08-16T23:59:00' })
    const b = borradorDeEvento(v)
    expect(b.end_date).toBe('2026-08-16')
    expect(b.start_time).toBe('')
    expect(b.end_time).toBe('')
  })

  test('un cumpleaños conserva el año de nacimiento', () => {
    const c = event({ kind: 'cumple', all_day: true, start_at: '2026-03-02T00:00:00', birth_year: 2015 })
    expect(borradorDeEvento(c).birth_year).toBe('2015')
  })

  test('es lo mismo que abre el formulario de edición', () => {
    const e = event({ start_at: '2026-08-10T09:00:00', remind_before_minutes: 60 })
    expect(initDraft('edit', e, undefined)).toEqual(borradorDeEvento(e))
  })
})
