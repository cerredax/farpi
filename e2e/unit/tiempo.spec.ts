import { test, expect } from '@playwright/test'
import {
  ciudadesDeDemo,
  consultaDeCiudad,
  coordenadasDeLaPeticion,
  DIAS_DE_PREVISION,
  estadoDelTiempo,
  leerCiudades,
  leerPrevision,
  lugarDeLaFamilia,
  lugarValido,
  previsionDeDemo,
  redondearCoordenada,
  tiempoPorDia,
  type EstadoDelTiempo,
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
