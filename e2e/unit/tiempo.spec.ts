import { test, expect } from '@playwright/test'
import {
  ciudadesDeDemo,
  cuandoLlueve,
  lluviaDelEje,
  consultaDeCiudad,
  coordenadasDeLaPeticion,
  DIAS_CON_HORAS,
  DIAS_DE_PREVISION,
  estadoDelTiempo,
  horasDeDemo,
  horasDeDemoDe,
  horasDeLaTira,
  leerCiudades,
  leerHoras,
  leerPrevision,
  LLUVIA_POR_HORAS,
  lugarDeLaFamilia,
  lugarValido,
  previsionDeDemo,
  redondearCoordenada,
  tiempoPorDia,
  tiempoPorHora,
  tramosDeLluvia,
  resumenDeLluvia,
  type EstadoDelTiempo,
  type TiempoDeLaHora,
} from '@/lib/tiempo'
import { buscarCiudades, olvidarPrevisiones, pedirPrevision, previsionDe } from '@/lib/tiempo-openmeteo'
import { es } from '@/lib/i18n/es'
import { en } from '@/lib/i18n/en'

// El tiempo del calendario (23-12-2026). Lo que se prueba es lo que no se puede ver
// en pantalla sin red: cómo se lee lo que contesta Open-Meteo, qué lugar vale, qué
// dibujo toca a cada código y cómo se porta el servidor cuando el proveedor falla.
//
// Las respuestas de ejemplo son las **reales** de ese día (recortadas), no
// inventadas: la forma de `daily`, la clave `results` que falta cuando no hay nada y
// el `feature_code` de un aeropuerto están sacados de llamadas hechas a la API.

/** Madrid, `daily`, tres primeros días. */
const PREVISION_REAL = {
  latitude: 40.39599,
  longitude: -3.6793447,
  timezone: 'Europe/Madrid',
  daily: {
    time: ['2026-12-23', '2026-12-24', '2026-12-25'],
    weather_code: [3, 45, 1],
    temperature_2m_max: [12.7, 12.7, 13.6],
    temperature_2m_min: [3.2, 2.5, 1.8],
    precipitation_probability_max: [0, 0, 0],
  },
}

/**
 * Madrid, `hourly`: cinco horas **de verdad** del 23-12-2026 (la respuesta tiene 384, una por
 * hora de cada uno de los dieciséis días; aquí van recortadas). 5,5° y 10,6° son tal cual.
 */
const HORAS_REALES = {
  hourly: {
    time: ['2026-12-23T08:00', '2026-12-23T11:00', '2026-12-23T14:00', '2026-12-23T17:00', '2026-12-23T20:00'],
    weather_code: [2, 2, 3, 1, 3],
    temperature_2m: [3, 5.5, 10.6, 11.5, 8.2],
    precipitation_probability: [0, 0, 0, 0, 0],
  },
}

/** Una respuesta con las veinticuatro horas de `dias` días seguidos desde el 23-12-2026. */
function horasSeguidas(dias: number) {
  const time: string[] = []
  for (let d = 0; d < dias; d++) {
    for (let h = 0; h < 24; h++) time.push(`2026-12-${String(23 + d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00`)
  }
  return {
    hourly: {
      time,
      weather_code: time.map(() => 1),
      temperature_2m: time.map((_, i) => i % 24),
      precipitation_probability: time.map(() => 10),
    },
  }
}

const hora = (h: number, lluvia: number | null, fecha = '2026-12-23'): TiempoDeLaHora =>
  ({ fecha, hora: h, codigo: 63, temp: 10, lluvia })

test.describe('qué dibujo toca a cada código', () => {
  // Los códigos que documenta Open-Meteo. Si aparece uno nuevo y nadie lo mapea, el
  // día se queda sin chip (mejor eso que un dibujo equivocado), pero que sea a propósito.
  const DOCUMENTADOS = [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]

  test('todos los códigos documentados tienen estado y dibujo', () => {
    for (const codigo of DOCUMENTADOS) {
      const info = estadoDelTiempo(codigo)
      expect(info, `código ${codigo}`).not.toBeNull()
      expect(info!.emoji.length).toBeGreaterThan(0)
    }
  })

  test('ningún estado se dibuja con un emoji que en Windows sale como un cuadrado', () => {
    // `🌫️` y `🌁` (niebla) son un cuadrado en Windows 11: la niebla es una nube.
    for (const codigo of DOCUMENTADOS) {
      expect(estadoDelTiempo(codigo)!.emoji, `código ${codigo}`).not.toMatch(/🌫|🌁/u)
    }
    expect(estadoDelTiempo(45)!.emoji).toBe('☁️')
  })

  test('un código que no se conoce no se pinta', () => {
    for (const codigo of [4, 10, 44, 100, -1, 1.5, NaN]) expect(estadoDelTiempo(codigo)).toBeNull()
  })

  test('los casos de cada grupo', () => {
    const estado = (c: number) => estadoDelTiempo(c)?.estado
    expect(estado(0)).toBe('despejado')
    expect(estado(3)).toBe('cubierto')
    expect(estado(48)).toBe('niebla')
    expect(estado(65)).toBe('lluvia')
    expect(estado(82)).toBe('chubascos')
    expect(estado(86)).toBe('chubascosDeNieve')
    expect(estado(99)).toBe('tormenta')
  })

  test('cada estado tiene su texto en castellano y en inglés', () => {
    // Si se añade un estado y se olvida el texto, la etiqueta saldría «undefined, máxima…».
    const estados = [...new Set(DOCUMENTADOS.map(c => estadoDelTiempo(c)!.estado))] as EstadoDelTiempo[]
    for (const estado of estados) {
      expect(es.calendario.tiempo.estados[estado], `es ${estado}`).toBeTruthy()
      expect(en.calendario.tiempo.estados[estado], `en ${estado}`).toBeTruthy()
    }
  })

  test('la etiqueta dice todo con palabras, y la lluvia solo si se sabe', () => {
    expect(es.calendario.tiempo.etiqueta('Despejado', 14, 5, 10))
      .toBe('Despejado, máxima 14°, mínima 5°, 10 % de probabilidad de lluvia')
    expect(es.calendario.tiempo.etiqueta('Despejado', 14, 5, null)).toBe('Despejado, máxima 14°, mínima 5°')
    expect(en.calendario.tiempo.etiqueta('Clear', 14, 5, 10)).toBe('Clear, high 14°, low 5°, 10 % chance of rain')
  })
})

test.describe('leer la previsión de Open-Meteo', () => {
  test('la respuesta real se lee día a día, con las temperaturas redondeadas', () => {
    expect(leerPrevision(PREVISION_REAL)).toEqual([
      { fecha: '2026-12-23', codigo: 3, max: 13, min: 3, lluvia: 0 },
      { fecha: '2026-12-24', codigo: 45, max: 13, min: 3, lluvia: 0 },
      { fecha: '2026-12-25', codigo: 1, max: 14, min: 2, lluvia: 0 },
    ])
  })

  test('lo que no tiene la forma de una previsión da lista vacía, no una excepción', () => {
    for (const raro of [null, undefined, 42, 'x', [], {}, { daily: null }, { daily: 'x' }, { daily: { time: [] } },
      { daily: { time: ['2026-12-23'], weather_code: [1] } }]) {
      expect(leerPrevision(raro)).toEqual([])
    }
  })

  test('un día al que le falta algo, o con un código que no se pinta, se salta', () => {
    const dias = leerPrevision({
      daily: {
        time: ['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', 'mañana'],
        weather_code: [1, null, 4, 2, 1],
        temperature_2m_max: [10, 10, 10, null, 10],
        temperature_2m_min: [2, 2, 2, 2, 2],
        precipitation_probability_max: [0, 0, 0, 0, 0],
      },
    })
    // Solo el primero está entero: el segundo no tiene código, el tercero tiene uno
    // desconocido, el cuarto no tiene máxima y el quinto no tiene fecha.
    expect(dias.map(d => d.fecha)).toEqual(['2026-12-23'])
  })

  test('sin probabilidad de lluvia, el día se lee igual', () => {
    const { precipitation_probability_max: _fuera, ...sinLluvia } = PREVISION_REAL.daily
    void _fuera
    const dias = leerPrevision({ daily: sinLluvia })
    expect(dias).toHaveLength(3)
    expect(dias.every(d => d.lluvia === null)).toBe(true)
  })

  test('el último día puede venir entero a null y el anterior sin lluvia: pasa de verdad (Greenwich, 23-12-2026)', () => {
    // El modelo no llega a los 16 días en todas las zonas: Open-Meteo rellena el último con
    // nulos, y el penúltimo trae la probabilidad de lluvia a null pero el resto entero.
    const dias = leerPrevision({
      daily: {
        time: ['2027-01-05', '2027-01-06', '2027-01-07'],
        weather_code: [3, 53, null],
        temperature_2m_max: [6.9, 13.5, null],
        temperature_2m_min: [3.4, 4.7, null],
        precipitation_probability_max: [31, null, null],
      },
    })
    expect(dias).toEqual([
      { fecha: '2027-01-05', codigo: 3, max: 7, min: 3, lluvia: 31 },
      { fecha: '2027-01-06', codigo: 53, max: 14, min: 5, lluvia: null },
    ])
  })

  test('un -0,4 redondea a 0 y no a -0 (que se vería «-0°»)', () => {
    const [dia] = leerPrevision({
      daily: { time: ['2026-01-05'], weather_code: [71], temperature_2m_max: [-0.4], temperature_2m_min: [-3.6] },
    })
    expect(Object.is(dia.max, 0)).toBe(true)
    expect(dia.min).toBe(-4)
  })

  test('el mapa por fecha es lo que buscan las vistas', () => {
    const mapa = tiempoPorDia(leerPrevision(PREVISION_REAL))
    expect(mapa['2026-12-24'].codigo).toBe(45)
    expect(mapa['2026-12-31']).toBeUndefined()
  })
})

test.describe('leer el tiempo hora a hora', () => {
  test('la respuesta real se lee hora a hora, con las temperaturas redondeadas', () => {
    expect(leerHoras(HORAS_REALES)).toEqual([
      { fecha: '2026-12-23', hora: 8, codigo: 2, temp: 3, lluvia: 0 },
      { fecha: '2026-12-23', hora: 11, codigo: 2, temp: 6, lluvia: 0 },
      { fecha: '2026-12-23', hora: 14, codigo: 3, temp: 11, lluvia: 0 },
      { fecha: '2026-12-23', hora: 17, codigo: 1, temp: 12, lluvia: 0 },
      { fecha: '2026-12-23', hora: 20, codigo: 3, temp: 8, lluvia: 0 },
    ])
  })

  test('solo se quedan las horas de los cuatro primeros días: de dieciséis días de horas, noventa y seis', () => {
    expect(DIAS_CON_HORAS).toBe(4)
    const horas = leerHoras(horasSeguidas(16))
    expect(horas).toHaveLength(4 * 24)
    expect([...new Set(horas.map(h => h.fecha))]).toEqual(['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'])
    expect(horas[0]).toMatchObject({ fecha: '2026-12-23', hora: 0 })
    expect(horas.at(-1)).toMatchObject({ fecha: '2026-12-26', hora: 23 })
    // Y el número de días se puede pedir.
    expect(leerHoras(horasSeguidas(16), 1)).toHaveLength(24)
  })

  test('lo que no tiene la forma de unas horas da lista vacía, no una excepción', () => {
    for (const raro of [null, undefined, 42, 'x', [], {}, { hourly: null }, { hourly: 'x' }, { hourly: { time: [] } },
      { hourly: { time: ['2026-12-23T08:00'], weather_code: [1] } }]) {
      expect(leerHoras(raro)).toEqual([])
    }
  })

  test('una hora a la que le falta algo, o con una marca o un código que no valen, se salta', () => {
    const horas = leerHoras({
      hourly: {
        time: ['2026-12-23T08:00', '2026-12-23T09:00', '2026-12-23T10:00', '2026-12-23T11:30', '2026-12-23T24:00', 'mañana', '2026-12-23T12:00'],
        weather_code: [1, null, 4, 1, 1, 1, 2],
        temperature_2m: [10, 10, 10, 10, 10, 10, null],
        precipitation_probability: [0, 0, 0, 0, 0, 0, 0],
      },
    })
    // Solo la primera está entera: la segunda no tiene código, la tercera tiene uno desconocido,
    // la cuarta no es una hora en punto, la quinta es la hora 24, la sexta no es una fecha y la
    // séptima no tiene temperatura.
    expect(horas.map(h => h.hora)).toEqual([8])
  })

  test('sin probabilidad de lluvia, la hora se lee igual', () => {
    const { precipitation_probability: _fuera, ...sinLluvia } = HORAS_REALES.hourly
    void _fuera
    const horas = leerHoras({ hourly: sinLluvia })
    expect(horas).toHaveLength(5)
    expect(horas.every(h => h.lluvia === null)).toBe(true)
  })

  test('agrupadas por fecha y en orden, que es como las busca la vista Día', () => {
    const mapa = tiempoPorHora([hora(9, 0, '2026-12-24'), hora(10, 0), hora(8, 0), hora(7, 0, '2026-12-24')])
    expect(Object.keys(mapa).sort()).toEqual(['2026-12-23', '2026-12-24'])
    expect(mapa['2026-12-23'].map(h => h.hora)).toEqual([8, 10])
    expect(mapa['2026-12-24'].map(h => h.hora)).toEqual([7, 9])
    expect(mapa['2026-12-31']).toBeUndefined()
  })
})

// La tira hora a hora del sheet del tiempo (28-12-2026): las horas del día, de 7 a 21, en orden y sin repetir.
test.describe('la tira de horas del sheet del tiempo', () => {
  const hora = (h: number, temp = 10): TiempoDeLaHora => ({ fecha: '2026-06-17', hora: h, codigo: 1, temp, lluvia: 0 })

  test('se queda con las horas del día, de 7 a 21, en orden', () => {
    const todas = Array.from({ length: 24 }, (_, h) => hora(23 - h))
    expect(horasDeLaTira(todas).map(h => h.hora)).toEqual([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21])
  })

  test('una hora repetida sale una vez (la primera), y sin horas no hay tira', () => {
    expect(horasDeLaTira([hora(9, 12), hora(9, 30), hora(8)]).map(h => [h.hora, h.temp])).toEqual([[8, 10], [9, 12]])
    expect(horasDeLaTira(undefined)).toEqual([])
    expect(horasDeLaTira([hora(3), hora(23)])).toEqual([])
  })
})

test.describe('cuándo llueve', () => {
  test('un tramo de horas seguidas, con la hora en que acaba', () => {
    expect(tramosDeLluvia([hora(15, 10), hora(16, 60), hora(17, 80), hora(18, 50), hora(19, 5)])).toEqual([{ desde: 16, hasta: 19 }])
    // Una sola hora: de 17 a 18.
    expect(tramosDeLluvia([hora(17, 90)])).toEqual([{ desde: 17, hasta: 18 }])
  })

  test('sin horas, o sin ninguna lluviosa, no hay tramos', () => {
    expect(tramosDeLluvia(undefined)).toEqual([])
    expect(tramosDeLluvia([])).toEqual([])
    expect(tramosDeLluvia([hora(16, 5), hora(17, 39), hora(18, null)])).toEqual([])
    expect(resumenDeLluvia([hora(16, 5)])).toBeNull()
  })

  test(`el umbral es ${LLUVIA_POR_HORAS} %: justo en él ya cuenta, un punto por debajo no`, () => {
    expect(tramosDeLluvia([hora(12, LLUVIA_POR_HORAS)])).toEqual([{ desde: 12, hasta: 13 }])
    expect(tramosDeLluvia([hora(12, LLUVIA_POR_HORAS - 1)])).toEqual([])
  })

  test('la madrugada y la noche cerrada no cuentan: llueve a las 3 y nadie cambia un plan por eso', () => {
    expect(tramosDeLluvia([hora(3, 90), hora(4, 90), hora(23, 90)])).toEqual([])
    // Las 7:00 es la primera que cuenta y las 22:00 la última (acaba a las 23, la última fila del eje).
    expect(tramosDeLluvia([hora(6, 90), hora(7, 90)])).toEqual([{ desde: 7, hasta: 8 }])
    expect(tramosDeLluvia([hora(21, 90), hora(22, 90), hora(23, 90)])).toEqual([{ desde: 21, hasta: 23 }])
  })

  // 27-12-2026: era una sola ventana de la primera a la última («de 8 a 19») y se comía el mediodía seco.
  test('si llueve de 8 a 9 y de 17 a 19, son dos tramos y el mediodía queda seco', () => {
    const horas = [hora(8, 70), hora(9, 30), hora(13, 5), hora(17, 55), hora(18, 62)]
    expect(tramosDeLluvia(horas)).toEqual([{ desde: 8, hasta: 9 }, { desde: 17, hasta: 19 }])
    // «hasta» es la más alta de las horas con lluvia, no la del día entero.
    expect(resumenDeLluvia(horas)).toEqual({ tipo: 'tramos', tramos: [{ desde: 8, hasta: 9 }, { desde: 17, hasta: 19 }], maxima: 70 })
  })

  test('con más de dos tramos es lluvia intermitente', () => {
    const horas = [hora(8, 50), hora(11, 45), hora(14, 60), hora(19, 41)]
    const r = resumenDeLluvia(horas)!
    expect(r.tipo).toBe('intermitente')
    expect(r.tramos).toHaveLength(4)
    expect(r.maxima).toBe(60)
  })

  test('cuándo llueve se dice con palabras: un tramo, dos o intermitente, en los dos idiomas', () => {
    const uno = resumenDeLluvia([hora(16, 40), hora(17, 57), hora(18, 50)])
    expect(cuandoLlueve(uno, es.calendario.tiempo)).toBe('de 16 a 19 h')
    expect(cuandoLlueve(uno, es.calendario.tiempo, true)).toBe('16–19 h')
    const dos = resumenDeLluvia([hora(8, 70), hora(17, 55), hora(18, 62)])
    expect(cuandoLlueve(dos, es.calendario.tiempo)).toBe('de 8 a 9 y de 17 a 19 h')
    expect(cuandoLlueve(dos, es.calendario.tiempo, true)).toBe('8–9 · 17–19 h')
    expect(cuandoLlueve(dos, en.calendario.tiempo)).toBe('8–9 and 17–19 h')
    const muchos = resumenDeLluvia([hora(8, 50), hora(11, 45), hora(14, 60), hora(19, 41)])
    expect(cuandoLlueve(muchos, es.calendario.tiempo)).toBe('intermitente')
    expect(cuandoLlueve(null, es.calendario.tiempo)).toBeNull()
  })

  test('el eje: un tramo con el mismo porcentaje lo dice una vez, en su banda', () => {
    const r = lluviaDelEje([hora(16, 57), hora(17, 57), hora(18, 57), hora(19, 5)])
    expect(r.tramos).toEqual([{ desde: 16, hasta: 19, porcentaje: 57 }])
    expect(r.etiquetas).toEqual([])
  })

  test('el eje: si el porcentaje cambia, se dice al empezar y en cada cambio, no en cada hora', () => {
    const r = lluviaDelEje([hora(16, 45), hora(17, 57), hora(18, 57), hora(19, 70)])
    expect(r.tramos).toEqual([{ desde: 16, hasta: 20, porcentaje: null }])
    expect(r.etiquetas).toEqual([{ hora: 16, lluvia: 45 }, { hora: 17, lluvia: 57 }, { hora: 19, lluvia: 70 }])
  })

  test('el eje: dos tramos separados siguen separados, cada uno con lo suyo', () => {
    const r = lluviaDelEje([hora(8, 50), hora(12, 5), hora(17, 57), hora(18, 60)])
    expect(r.tramos).toEqual([{ desde: 8, hasta: 9, porcentaje: 50 }, { desde: 17, hasta: 19, porcentaje: null }])
    expect(r.etiquetas).toEqual([{ hora: 17, lluvia: 57 }, { hora: 18, lluvia: 60 }])
  })

  test('el eje: lluvia intermitente, valores bajos y horas sin dato', () => {
    // Cuatro tramos sueltos: cada uno es una banda con su porcentaje.
    expect(lluviaDelEje([hora(8, 50), hora(11, 45), hora(14, 60), hora(19, 41)]).tramos.map(t => t.porcentaje)).toEqual([50, 45, 60, 41])
    // Por debajo de la banda (de 20 a 39 %), la regla de siempre, sin repetir el de la hora anterior.
    expect(lluviaDelEje([hora(10, 25), hora(11, 25), hora(12, 30), hora(13, 10)]).etiquetas)
      .toEqual([{ hora: 10, lluvia: 25 }, { hora: 12, lluvia: 30 }])
    // Sin dato o sin horas, nada.
    expect(lluviaDelEje([hora(10, null), hora(11, null)])).toEqual({ tramos: [], etiquetas: [] })
    expect(lluviaDelEje(undefined)).toEqual({ tramos: [], etiquetas: [] })
  })

  // 28-12-2026: la banda acababa a las 22:00 («16–22 h») y la fila de las 22:00, que el eje pinta, decía «88 %».
  test('el eje: la banda llega hasta la última hora con lluvia, también pasadas las 22', () => {
    const horas = [hora(16, 60), hora(17, 60), hora(18, 70), hora(19, 70), hora(20, 80), hora(21, 85), hora(22, 88), hora(23, 10)]
    const r = lluviaDelEje(horas)
    expect(r.tramos).toEqual([{ desde: 16, hasta: 23, porcentaje: null }])
    // La hora de las 22 ya no es un porcentaje suelto fuera de la banda: si cambia, lo dice dentro de ella.
    expect(r.etiquetas.find(e => e.hora === 22)).toEqual({ hora: 22, lluvia: 88 })
    expect(r.tramos.some(t => 22 >= t.desde && 22 < t.hasta)).toBe(true)
    // Y la madrugada también: si el eje la pinta, se ve dónde llueve.
    expect(lluviaDelEje([hora(5, 90), hora(6, 90), hora(7, 90)]).tramos).toEqual([{ desde: 5, hasta: 8, porcentaje: 90 }])
    // Lo que se dice con palabras llega hasta las 23 (28-12-2026), como la banda: la misma lluvia, el mismo tramo.
    expect(tramosDeLluvia(horas)).toEqual([{ desde: 16, hasta: 23 }])
    expect(cuandoLlueve(resumenDeLluvia(horas), es.calendario.tiempo, true)).toBe('16–23 h')
    expect(cuandoLlueve(resumenDeLluvia(horas), es.calendario.tiempo)).toBe('de 16 a 23 h')
    // Y la probabilidad más alta cuenta la de las 22, que antes quedaba fuera.
    expect(resumenDeLluvia(horas)?.maxima).toBe(88)
  })

  test('las horas repetidas o desordenadas no parten un tramo', () => {
    expect(tramosDeLluvia([hora(18, 60), hora(16, 60), hora(17, 60), hora(17, 60)])).toEqual([{ desde: 16, hasta: 19 }])
  })
})

test.describe('leer las ciudades del geocoding', () => {
  const madrid = {
    id: 3117735, name: 'Madrid', latitude: 40.4165, longitude: -3.70256, feature_code: 'PPLC',
    country_code: 'ES', timezone: 'Europe/Madrid', country: 'España',
    admin1: 'Comunidad Autónoma de Madrid', admin2: 'Provincia de Madrid',
  }
  const madridejos = {
    id: 2514334, name: 'Madridejos', latitude: 39.46823, longitude: -3.53196, feature_code: 'PPLA3',
    country: 'España', admin1: 'Comunidad Autónoma de Castilla-La Mancha', admin2: 'Provincia de Toledo',
  }

  test('la respuesta real: nombre, provincia y país para distinguir homónimas', () => {
    expect(leerCiudades({ results: [madrid, madridejos] })).toEqual([
      { nombre: 'Madrid', zona: 'Provincia de Madrid, España', lat: 40.42, lon: -3.7 },
      { nombre: 'Madridejos', zona: 'Provincia de Toledo, España', lat: 39.47, lon: -3.53 },
    ])
  })

  test('sin `results` es «no hay nada»: así contesta la API a «zzzzqqq»', () => {
    expect(leerCiudades({ generationtime_ms: 0.12 })).toEqual([])
    expect(leerCiudades(null)).toEqual([])
    expect(leerCiudades({ results: 'x' })).toEqual([])
  })

  test('los aeropuertos y lo que no es una población se quedan fuera', () => {
    const aeropuerto = { ...madrid, name: 'Aeropuerto de Logroño Agoncillo', feature_code: 'AIRP' }
    expect(leerCiudades({ results: [aeropuerto, madrid] }).map(c => c.nombre)).toEqual(['Madrid'])
  })

  test('dos filas con el mismo nombre y la misma zona son una', () => {
    // «Las Palmas» sale dos veces en Santa Cruz de Tenerife.
    const laPalmas = { ...madrid, name: 'Las Palmas', admin2: 'Provincia de Santa Cruz de Tenerife' }
    const otra = { ...laPalmas, latitude: 28.5, longitude: -16.3 }
    expect(leerCiudades({ results: [laPalmas, otra] })).toHaveLength(1)
  })

  test('sin provincia (la API no devuelve los campos vacíos), la zona es solo el país', () => {
    const { admin1: _a, admin2: _b, ...sinZona } = madrid
    void _a; void _b
    expect(leerCiudades({ results: [sinZona] })[0].zona).toBe('España')
  })

  test('un resultado sin coordenadas o sin nombre se salta', () => {
    expect(leerCiudades({ results: [{ ...madrid, latitude: null }, { ...madrid, name: '' }, null, 3, madrid] })).toHaveLength(1)
  })

  test('como mucho seis, que es lo que cabe en el móvil', () => {
    const muchas = Array.from({ length: 10 }, (_, i) => ({ ...madrid, name: `Villa ${i}` }))
    expect(leerCiudades({ results: muchas })).toHaveLength(6)
  })
})

test.describe('qué es un lugar válido', () => {
  test('el nombre se limpia y las coordenadas se redondean a dos decimales', () => {
    expect(lugarValido({ nombre: '  Sant   Cugat ', lat: 41.4721, lon: 2.0864 }))
      .toEqual({ nombre: 'Sant Cugat', lat: 41.47, lon: 2.09 })
  })

  test('lo que no es un lugar se rechaza', () => {
    const malos: unknown[] = [
      null, undefined, 'Madrid', 7, {},
      { nombre: '', lat: 40, lon: -3 },
      { nombre: '   ', lat: 40, lon: -3 },
      { nombre: 'x'.repeat(81), lat: 40, lon: -3 },
      { nombre: 'Madrid', lat: 91, lon: -3 },
      { nombre: 'Madrid', lat: 40, lon: -181 },
      { nombre: 'Madrid', lat: '40', lon: -3 },
      { nombre: 'Madrid', lat: NaN, lon: -3 },
      { nombre: 'Madrid', lat: Infinity, lon: -3 },
      { nombre: 'Madrid', lat: null, lon: -3 },
      { nombre: 'Madrid', lat: 40 },
    ]
    for (const malo of malos) expect(lugarValido(malo), JSON.stringify(malo)).toBeNull()
  })

  test('el 0 es una coordenada válida: el meridiano de Greenwich existe', () => {
    expect(lugarValido({ nombre: 'Greenwich', lat: 51.48, lon: 0 })).not.toBeNull()
  })

  test('redondear no deja -0', () => {
    expect(Object.is(redondearCoordenada(-0.001), 0)).toBe(true)
    expect(redondearCoordenada(40.4165)).toBe(40.42)
  })

  test('la ciudad de una familia: las tres columnas o ninguna', () => {
    expect(lugarDeLaFamilia({ weather_city: 'Madrid', weather_lat: 40.42, weather_lon: -3.7 }))
      .toEqual({ nombre: 'Madrid', lat: 40.42, lon: -3.7 })
    expect(lugarDeLaFamilia({ weather_city: null, weather_lat: null, weather_lon: null })).toBeNull()
    // Una fila de antes de aplicar el SQL: las columnas ni existen.
    expect(lugarDeLaFamilia({})).toBeNull()
    expect(lugarDeLaFamilia(null)).toBeNull()
    expect(lugarDeLaFamilia(undefined)).toBeNull()
    // Un nombre sin coordenadas no se puede pedir.
    expect(lugarDeLaFamilia({ weather_city: 'Madrid', weather_lat: null, weather_lon: null })).toBeNull()
  })
})

test.describe('lo que llega a las rutas', () => {
  const params = (q: string) => new URLSearchParams(q)

  test('las coordenadas de la petición', () => {
    expect(coordenadasDeLaPeticion(params('lat=40.4165&lon=-3.70256'))).toEqual({ lat: 40.42, lon: -3.7 })
    expect(coordenadasDeLaPeticion(params('lat=0&lon=0'))).toEqual({ lat: 0, lon: 0 })
  })

  test('sin parámetro no es 0,0: `Number(null)` valdría 0 y pediría el golfo de Guinea', () => {
    expect(coordenadasDeLaPeticion(params(''))).toBeNull()
    expect(coordenadasDeLaPeticion(params('lat=40'))).toBeNull()
    expect(coordenadasDeLaPeticion(params('lon=-3'))).toBeNull()
    expect(coordenadasDeLaPeticion(params('lat=&lon='))).toBeNull()
  })

  test('lo que no es un número o está fuera de rango se rechaza', () => {
    for (const q of ['lat=abc&lon=1', 'lat=91&lon=0', 'lat=0&lon=181', 'lat=NaN&lon=0', 'lat=Infinity&lon=0']) {
      expect(coordenadasDeLaPeticion(params(q)), q).toBeNull()
    }
  })

  test('la consulta de ciudad: de dos a sesenta caracteres, sin espacios de sobra', () => {
    expect(consultaDeCiudad('  Sant   Cugat del Vallès ')).toBe('Sant Cugat del Vallès')
    expect(consultaDeCiudad('Ma')).toBe('Ma')
    expect(consultaDeCiudad('M')).toBeNull()
    expect(consultaDeCiudad('   ')).toBeNull()
    expect(consultaDeCiudad(null)).toBeNull()
    expect(consultaDeCiudad(undefined)).toBeNull()
    expect(consultaDeCiudad('x'.repeat(61))).toBeNull()
  })
})

test.describe('el tiempo del modo demo', () => {
  test('dieciséis días seguidos, y el mismo tiempo para la misma fecha', () => {
    const a = previsionDeDemo(new Date(2026, 11, 23))
    const b = previsionDeDemo(new Date(2026, 11, 23))
    expect(a).toHaveLength(DIAS_DE_PREVISION)
    expect(a).toEqual(b)
    expect(a[0].fecha).toBe('2026-12-23')
    expect(a[15].fecha).toBe('2027-01-07')
    // El día 24 sale igual mirando desde el 23 que desde el 24.
    expect(previsionDeDemo(new Date(2026, 11, 24))[0]).toEqual(a[1])
  })

  test('todos los días son algo que se sabe pintar, con la máxima por encima de la mínima', () => {
    for (const dia of previsionDeDemo(new Date(2026, 5, 1), 60)) {
      expect(estadoDelTiempo(dia.codigo), dia.fecha).not.toBeNull()
      expect(dia.max).toBeGreaterThan(dia.min)
      expect(dia.lluvia).toBeGreaterThanOrEqual(0)
      expect(dia.lluvia).toBeLessThanOrEqual(100)
    }
  })

  test('las horas de demo cuadran con su día: la máxima a las 15, la mínima a las 3, y la lluvia donde dice el día', () => {
    for (const dia of previsionDeDemo(new Date(2026, 5, 1), 60)) {
      const horas = horasDeDemo(dia)
      expect(horas, dia.fecha).toHaveLength(24)
      expect(horas.map(h => h.hora)).toEqual(Array.from({ length: 24 }, (_, i) => i))
      expect(horas.every(h => h.fecha === dia.fecha && estadoDelTiempo(h.codigo) !== null)).toBe(true)
      expect(horas[15].temp, dia.fecha).toBe(dia.max)
      expect(horas[3].temp, dia.fecha).toBe(dia.min)
      expect(Math.max(...horas.map(h => h.temp)), dia.fecha).toBe(dia.max)
      expect(Math.min(...horas.map(h => h.temp)), dia.fecha).toBe(dia.min)
      // La lluvia del día es la de su hora más lluviosa, como en Open-Meteo (`..._max`).
      expect(Math.max(...horas.map(h => h.lluvia ?? 0)), dia.fecha).toBe(dia.lluvia ?? 0)
      // Un día de lluvia llueve de 16 a 19; uno seco no tiene ventana.
      expect(tramosDeLluvia(horas), dia.fecha).toEqual((dia.lluvia ?? 0) >= LLUVIA_POR_HORAS ? [{ desde: 16, hasta: 19 }] : [])
    }
  })

  test('las horas de demo son las de los tres primeros días de la previsión, y las mismas para la misma fecha', () => {
    const dias = previsionDeDemo(new Date(2026, 11, 23))
    const horas = horasDeDemoDe(dias)
    expect(horas).toHaveLength(DIAS_CON_HORAS * 24)
    expect([...new Set(horas.map(h => h.fecha))]).toEqual(dias.slice(0, DIAS_CON_HORAS).map(d => d.fecha))
    expect(horasDeDemoDe(previsionDeDemo(new Date(2026, 11, 23)))).toEqual(horas)
  })

  test('el buscador de demo ignora mayúsculas y tildes', () => {
    expect(ciudadesDeDemo('malaga').map(c => c.nombre)).toEqual(['Málaga'])
    expect(ciudadesDeDemo('MAD').map(c => c.nombre)).toEqual(['Madrid'])
    expect(ciudadesDeDemo('')).toEqual([])
    expect(ciudadesDeDemo('zzzz')).toEqual([])
  })
})

// ─── El servidor ─────────────────────────────────────────────────────────────

/** Sustituye `fetch` por uno que cuenta y contesta lo que se le diga. */
function falsearFetch(respuesta: () => Response) {
  const original = globalThis.fetch
  const llamadas: URL[] = []
  globalThis.fetch = (async (entrada: RequestInfo | URL) => {
    llamadas.push(new URL(entrada instanceof Request ? entrada.url : String(entrada)))
    return respuesta()
  }) as typeof fetch
  return { llamadas, restaurar: () => { globalThis.fetch = original } }
}

const ok = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200 })
const MIN = 60 * 1000

test.describe('el servidor pide el tiempo a Open-Meteo', () => {
  test.describe.configure({ mode: 'serial' })
  test.beforeEach(() => olvidarPrevisiones())

  test('la petición lleva lo que Open-Meteo exige: `timezone` (obligatorio con `daily`) y 16 días', async () => {
    const falso = falsearFetch(() => ok(PREVISION_REAL))
    try {
      await pedirPrevision(40.42, -3.7)
    } finally { falso.restaurar() }
    const url = falso.llamadas[0]
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast')
    expect(url.searchParams.get('latitude')).toBe('40.42')
    expect(url.searchParams.get('longitude')).toBe('-3.7')
    expect(url.searchParams.get('timezone')).toBe('auto')
    expect(url.searchParams.get('forecast_days')).toBe('16')
    expect(url.searchParams.get('daily')?.split(',').sort()).toEqual(
      ['precipitation_probability_max', 'temperature_2m_max', 'temperature_2m_min', 'weather_code'])
    // Y las horas, en la misma petición: es una sola llamada por ciudad.
    expect(url.searchParams.get('hourly')?.split(',').sort()).toEqual(
      ['precipitation_probability', 'temperature_2m', 'weather_code'])
    expect(falso.llamadas).toHaveLength(1)
  })

  test('la previsión trae los días y las horas de los cuatro primeros, aunque Open-Meteo mande las de los dieciséis', async () => {
    const falso = falsearFetch(() => ok({ ...PREVISION_REAL, ...horasSeguidas(16) }))
    let prevision
    try {
      prevision = await pedirPrevision(40.42, -3.7)
    } finally { falso.restaurar() }
    expect(prevision.dias).toHaveLength(3)
    expect(prevision.horas).toHaveLength(4 * 24)
  })

  test('si Open-Meteo no manda horas, los días se sirven igual y las horas quedan vacías', async () => {
    const falso = falsearFetch(() => ok(PREVISION_REAL))
    let prevision
    try {
      prevision = await pedirPrevision(40.42, -3.7)
    } finally { falso.restaurar() }
    expect(prevision.dias).toHaveLength(3)
    expect(prevision.horas).toEqual([])
  })

  test('las horas se guardan con los días: dentro de los 30 minutos no se vuelve a pedir ni unas ni otros', async () => {
    const falso = falsearFetch(() => ok({ ...PREVISION_REAL, ...horasSeguidas(5) }))
    try {
      const primera = await previsionDe(40.42, -3.7, 0)
      const segunda = await previsionDe(40.42, -3.7, 29 * MIN)
      expect(segunda).toEqual(primera)
      expect(segunda.horas).toHaveLength(DIAS_CON_HORAS * 24)
      expect(falso.llamadas).toHaveLength(1)
    } finally { falso.restaurar() }
  })

  test('la búsqueda manda el texto codificado (los acentos de «Logroño» se rompen si no) y el idioma', async () => {
    const falso = falsearFetch(() => ok({ results: [{ name: 'Logroño', latitude: 42.46, longitude: -2.45, feature_code: 'PPLA', country: 'España' }] }))
    let ciudades
    try {
      ciudades = await buscarCiudades('Logroño', 'es')
    } finally { falso.restaurar() }
    const url = falso.llamadas[0]
    expect(url.origin + url.pathname).toBe('https://geocoding-api.open-meteo.com/v1/search')
    expect(url.searchParams.get('name')).toBe('Logroño')
    expect(url.search).toContain('name=Logro%C3%B1o')
    expect(url.searchParams.get('language')).toBe('es')
    expect(ciudades?.[0].nombre).toBe('Logroño')
  })

  test('una respuesta 200 sin ningún día es un fallo, no un tiempo vacío que se guarda', async () => {
    const falso = falsearFetch(() => ok({ daily: { time: [] } }))
    try {
      await expect(previsionDe(40.42, -3.7, 0)).rejects.toThrow()
      await expect(previsionDe(40.42, -3.7, 1)).rejects.toThrow()
    } finally { falso.restaurar() }
    expect(falso.llamadas).toHaveLength(2) // no se guardó nada: la segunda volvió a pedir
  })

  test('dentro de los 30 minutos no se vuelve a pedir; pasados, sí', async () => {
    const falso = falsearFetch(() => ok(PREVISION_REAL))
    try {
      await previsionDe(40.42, -3.7, 0)
      await previsionDe(40.42, -3.7, 29 * MIN)
      expect(falso.llamadas).toHaveLength(1)
      await previsionDe(40.42, -3.7, 31 * MIN)
      expect(falso.llamadas).toHaveLength(2)
    } finally { falso.restaurar() }
  })

  test('cada ciudad tiene su entrada', async () => {
    const falso = falsearFetch(() => ok(PREVISION_REAL))
    try {
      await previsionDe(40.42, -3.7, 0)
      await previsionDe(41.39, 2.16, 0)
      await previsionDe(40.42, -3.7, 1)
      expect(falso.llamadas).toHaveLength(2)
    } finally { falso.restaurar() }
  })

  test('si Open-Meteo falla, se sirve la última previsión de hace menos de seis horas', async () => {
    let caido = false
    const falso = falsearFetch(() => (caido ? new Response('no', { status: 503 }) : ok(PREVISION_REAL)))
    try {
      const buena = await previsionDe(40.42, -3.7, 0)
      caido = true
      expect(await previsionDe(40.42, -3.7, 31 * MIN)).toEqual(buena)
      expect(await previsionDe(40.42, -3.7, 5 * 60 * MIN)).toEqual(buena)
    } finally { falso.restaurar() }
  })

  test('pasadas seis horas, una previsión vieja ya no vale y el fallo se nota', async () => {
    let caido = false
    const falso = falsearFetch(() => (caido ? new Response('no', { status: 503 }) : ok(PREVISION_REAL)))
    try {
      await previsionDe(40.42, -3.7, 0)
      caido = true
      await expect(previsionDe(40.42, -3.7, 7 * 60 * MIN)).rejects.toThrow()
    } finally { falso.restaurar() }
  })

  test('si falla y no hay nada guardado, el fallo sube (la ruta contesta 502)', async () => {
    const falso = falsearFetch(() => new Response('no', { status: 500 }))
    try {
      await expect(previsionDe(40.42, -3.7, 0)).rejects.toThrow()
    } finally { falso.restaurar() }
  })

  test('la memoria tiene techo: con cien ciudades guardadas, una nueva echa a la más antigua', async () => {
    const falso = falsearFetch(() => ok(PREVISION_REAL))
    try {
      for (let i = 0; i < 100; i++) await previsionDe(i / 10, 0, 0)
      expect(falso.llamadas).toHaveLength(100)
      await previsionDe(50, 50, 0) // la 101: sale la primera (0, 0)
      expect(falso.llamadas).toHaveLength(101)
      await previsionDe(0.1, 0, 0) // sigue guardada
      expect(falso.llamadas).toHaveLength(101)
      await previsionDe(0, 0, 0) // la echada: vuelve a pedirse
      expect(falso.llamadas).toHaveLength(102)
    } finally { falso.restaurar() }
  })
})
