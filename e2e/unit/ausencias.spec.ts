import { test, expect } from '@playwright/test'
import { diaVecino, fechasDeAusencia, finDeAusencia, franjasDeLosDias, ordenDeAusencias, periodoDeAusencia, tramosDeAusencia } from '@/lib/ausencias'
import { resumenDelDia } from '@/components/calendar/DayActivity'
import { calendario as en } from '@/lib/i18n/en/calendario'
import { localeDeFechas } from '@/lib/i18n/fechas'
import type { FamilyMember } from '@/types'
import { event } from './fixtures'

// Quién falta en los días que se ven: dónde va cada franja y cómo se dice su periodo.

function miembro(id: string): FamilyMember {
  return { id, family_id: 'f1', user_id: id, display_name: id, avatar_url: null, color: null, role: 'member', created_at: '' }
}
const DOS = [miembro('m1'), miembro('m2')]

function ausencia(member_id: string | null, desde: string, hasta: string, kind: 'vacaciones' | 'descanso' = 'vacaciones', id?: string) {
  return event({ ...(id ? { id } : {}), kind, all_day: true, member_id, start_at: `${desde}T00:00:00`, end_at: `${hasta}T23:59:00` })
}

/** Los días de `desde` a `hasta`, los dos incluidos. */
function dias(desde: string, hasta: string): string[] {
  const r = [desde]
  while (r[r.length - 1] !== hasta) r.push(diaVecino(r[r.length - 1], 1))
  return r
}

// El caso de referencia: Carlos de vacaciones del 15 al 21 de junio, María descansa el 17 y el 18.
const carlos = ausencia('m1', '2026-06-15', '2026-06-21', 'vacaciones', 'carlos')
const maria = ausencia('m2', '2026-06-17', '2026-06-18', 'descanso', 'maria')
const SEMANA = dias('2026-06-15', '2026-06-21')

test.describe('franjasDeLosDias', () => {
  test('el caso de referencia: dos franjas el 17, cada una en su carril', () => {
    const { porDia, carriles } = franjasDeLosDias([carlos, maria], DOS, SEMANA)
    expect(carriles).toBe(2)
    const del17 = porDia.get('2026-06-17')!
    expect(del17.ocultas).toBe(0)
    expect(del17.franjas.map(f => [f.evento?.id, f.kind, f.carril])).toEqual([
      ['carlos', 'vacaciones', 0],
      ['maria', 'descanso', 1],
    ])
  })

  // El fallo que lo motivó: las vacaciones bajaban a la segunda línea el día que entraba otro descanso.
  test('las vacaciones van a la misma altura en todo su tramo', () => {
    const { porDia } = franjasDeLosDias([carlos, maria], DOS, SEMANA)
    for (const dia of SEMANA) {
      expect(porDia.get(dia)!.franjas.find(f => f.evento?.id === 'carlos')!.carril).toBe(0)
    }
  })

  // Al revés: el descanso que empieza antes se queda arriba y las vacaciones que llegan después van debajo,
  // aunque sean vacaciones.
  test('quien empieza antes se queda el carril de arriba', () => {
    const antes = ausencia('m2', '2026-06-14', '2026-06-16', 'descanso', 'antes')
    const despues = ausencia('m1', '2026-06-16', '2026-06-18', 'vacaciones', 'despues')
    const { porDia } = franjasDeLosDias([despues, antes], DOS, SEMANA)
    expect(porDia.get('2026-06-16')!.franjas.map(f => f.evento?.id)).toEqual(['antes', 'despues'])
    // El 17 el de arriba está libre, pero las vacaciones no suben: la línea no se rompe.
    expect(porDia.get('2026-06-17')!.franjas[0].carril).toBe(1)
  })

  test('los extremos se redondean donde empieza y acaba de verdad', () => {
    const { porDia } = franjasDeLosDias([carlos, maria], DOS, SEMANA)
    const de = (dia: string, id: string) => porDia.get(dia)!.franjas.find(f => f.evento?.id === id)!
    expect(de('2026-06-15', 'carlos')).toMatchObject({ primero: true, ultimo: false })
    expect(de('2026-06-17', 'carlos')).toMatchObject({ primero: false, ultimo: false })
    expect(de('2026-06-21', 'carlos')).toMatchObject({ primero: false, ultimo: true })
    expect(de('2026-06-17', 'maria')).toMatchObject({ primero: true, ultimo: false })
    expect(de('2026-06-18', 'maria')).toMatchObject({ primero: false, ultimo: true })
  })

  test('una ausencia de un día se cierra por los dos lados', () => {
    const uno = ausencia('m1', '2026-06-17', '2026-06-17', 'descanso')
    const { porDia } = franjasDeLosDias([uno], DOS, SEMANA)
    expect(porDia.get('2026-06-17')!.franjas[0]).toMatchObject({ primero: true, ultimo: true })
    expect(porDia.get('2026-06-16')!.franjas).toEqual([])
  })

  // Una rejilla que empieza el lunes 22 no redondea el 22 unas vacaciones que vienen del domingo.
  test('cruzar de semana o de mes no la corta: el extremo se mira en el calendario, no en la rejilla', () => {
    const cruza = ausencia('m1', '2026-06-28', '2026-07-03')
    const { porDia } = franjasDeLosDias([cruza], DOS, dias('2026-06-29', '2026-07-05'))
    expect(porDia.get('2026-06-29')!.franjas[0]).toMatchObject({ primero: false, ultimo: false })
    expect(porDia.get('2026-06-30')!.franjas[0]).toMatchObject({ primero: false, ultimo: false })
    expect(porDia.get('2026-07-01')!.franjas[0]).toMatchObject({ primero: false, ultimo: false })
    expect(porDia.get('2026-07-03')!.franjas[0]).toMatchObject({ primero: false, ultimo: true })
  })

  test('con tres a la vez caben dos y la tercera se cuenta aparte', () => {
    const abuela = ausencia(null, '2026-06-17', '2026-06-17', 'descanso', 'abuela')
    const { porDia, carriles } = franjasDeLosDias([carlos, maria, abuela], DOS, SEMANA)
    expect(carriles).toBe(2)
    const del17 = porDia.get('2026-06-17')!
    expect(del17.franjas).toHaveLength(2)
    expect(del17.ocultas).toBe(1)
    // El 16 solo está Carlos: nada oculto.
    expect(porDia.get('2026-06-16')!.ocultas).toBe(0)
  })

  test('con la casa entera fuera es una sola franja, y quien no entra en ella conserva la suya', () => {
    const otra = ausencia('m2', '2026-06-15', '2026-06-21', 'vacaciones', 'otra')
    const abuela = ausencia(null, '2026-06-17', '2026-06-17', 'descanso', 'abuela')
    const { porDia } = franjasDeLosDias([carlos, otra, abuela], DOS, SEMANA)
    const del17 = porDia.get('2026-06-17')!
    expect(del17.franjas.map(f => [f.evento?.id ?? 'casa', f.carril])).toEqual([['casa', 0], ['abuela', 1]])
    expect(porDia.get('2026-06-15')!.franjas[0]).toMatchObject({ evento: null, primero: true })
    expect(porDia.get('2026-06-21')!.franjas[0]).toMatchObject({ evento: null, ultimo: true })
  })

  test('sin ausencias no reserva carril', () => {
    const { porDia, carriles } = franjasDeLosDias([event({ start_at: '2026-06-17T10:30:00' })], DOS, SEMANA)
    expect(carriles).toBe(0)
    expect(porDia.get('2026-06-17')).toEqual({ franjas: [], ocultas: 0 })
  })
})

test.describe('tramosDeAusencia', () => {
  test('una pieza por ausencia, con las columnas que ocupa', () => {
    const { tramos, filas } = tramosDeAusencia([carlos, maria], SEMANA)
    expect(filas).toBe(2)
    expect(tramos.map(t => [t.evento.id, t.carril, t.desde, t.hasta])).toEqual([
      ['carlos', 0, 0, 6],
      ['maria', 1, 2, 3],
    ])
    expect(tramos[0]).toMatchObject({ empezoAntes: false, sigueDespues: false })
  })

  test('dice si empezó antes o sigue después de lo que se ve', () => {
    const { tramos } = tramosDeAusencia([carlos], dias('2026-06-17', '2026-06-19'))
    expect(tramos[0]).toMatchObject({ desde: 0, hasta: 2, empezoAntes: true, sigueDespues: true })
  })

  test('en la vista Día es una columna', () => {
    const { tramos, filas } = tramosDeAusencia([carlos, maria], ['2026-06-17'])
    expect(filas).toBe(2)
    expect(tramos.every(t => t.desde === 0 && t.hasta === 0)).toBe(true)
  })

  test('sin tope: tres a la vez son tres filas', () => {
    const abuela = ausencia(null, '2026-06-17', '2026-06-17', 'descanso')
    expect(tramosDeAusencia([carlos, maria, abuela], SEMANA).filas).toBe(3)
  })

  test('los planes no cuentan', () => {
    expect(tramosDeAusencia([event({ start_at: '2026-06-17T10:30:00' })], SEMANA)).toEqual({ tramos: [], filas: 0 })
  })
})

test.describe('periodoDeAusencia y finDeAusencia', () => {
  test('mismo mes: el mes se dice una vez', () => {
    expect(periodoDeAusencia(carlos)).toBe('Vacaciones del 15 al 21 de junio')
    expect(periodoDeAusencia(maria)).toBe('Descansa del 17 al 18 de junio')
  })

  test('un solo día', () => {
    expect(periodoDeAusencia(ausencia('m1', '2026-06-17', '2026-06-17', 'descanso'))).toBe('Descansa el 17 de junio')
    expect(periodoDeAusencia(ausencia('m1', '2026-06-17', '2026-06-17'))).toBe('Vacaciones el 17 de junio')
  })

  test('cruza de mes: los dos meses', () => {
    expect(periodoDeAusencia(ausencia('m1', '2026-06-28', '2026-07-03'))).toBe('Vacaciones del 28 de junio al 3 de julio')
  })

  test('cruza de año: el año también', () => {
    expect(periodoDeAusencia(ausencia('m1', '2026-12-28', '2027-01-03'))).toBe('Vacaciones del 28 de diciembre de 2026 al 3 de enero de 2027')
  })

  test('en inglés', () => {
    const locale = localeDeFechas('en')
    expect(periodoDeAusencia(carlos, en, locale)).toBe('On holiday from 15 to 21 June')
    expect(periodoDeAusencia(ausencia('m1', '2026-06-17', '2026-06-17', 'descanso'), en, locale)).toBe('Day off on 17 June')
  })

  test('la pastilla de la agenda: solo las fechas, cortas', () => {
    expect(fechasDeAusencia(ausencia('m1', '2026-06-22', '2026-06-22', 'descanso'))).toBe('22 jun')
    expect(fechasDeAusencia(maria)).toBe('17–18 jun')
    expect(fechasDeAusencia(ausencia('m1', '2026-06-28', '2026-07-03'))).toBe('28 jun – 3 jul')
    expect(fechasDeAusencia(ausencia('m1', '2026-12-28', '2027-01-03'))).toBe('28 dic – 3 ene')
    expect(fechasDeAusencia(carlos, en, localeDeFechas('en'))).toBe('15–21 Jun')
  })

  test('la vista Día dice hasta cuándo', () => {
    expect(finDeAusencia(carlos)).toBe('Vacaciones hasta el 21 de junio')
    expect(finDeAusencia(maria)).toBe('Descansa hasta el 18 de junio')
    expect(finDeAusencia(ausencia('m1', '2026-06-17', '2026-06-17', 'descanso'))).toBe('Descansa el 17 de junio')
  })

  test('el orden del detalle: por inicio y, a igualdad, vacaciones primero', () => {
    const descansoMismoDia = ausencia('m2', '2026-06-15', '2026-06-15', 'descanso', 'a')
    expect([maria, descansoMismoDia, carlos].sort(ordenDeAusencias).map(e => e.id)).toEqual(['carlos', 'a', 'maria'])
  })
})

test.describe('resumenDelDia', () => {
  test('cuenta planes y tareas y dice quién falta con su nombre', () => {
    expect(resumenDelDia({
      planes: 2,
      tareas: 2,
      ausentes: [{ nombre: 'Carlos', kind: 'vacaciones' }, { nombre: 'María', kind: 'descanso' }],
    })).toBe('2 planes, 2 tareas, Carlos de vacaciones, María descansa')
  })

  test('un plan y una tarea, en singular', () => {
    expect(resumenDelDia({ planes: 1, tareas: 1, ausentes: [] })).toBe('1 plan, 1 tarea')
  })

  test('la casa entera fuera se dice una vez', () => {
    expect(resumenDelDia({ planes: 0, tareas: 0, ausentes: [], familia: 'vacaciones' })).toMatch(/familia/)
  })

  test('un día vacío', () => {
    expect(resumenDelDia({ planes: 0, tareas: 0, ausentes: [] })).toBe('sin planes')
  })
})
