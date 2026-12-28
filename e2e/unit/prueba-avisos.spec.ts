import { test, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { enviarPruebaDeAviso } from '@/lib/prueba-avisos'
import { probarAvisos } from '@/lib/push'
import { avisoDelDia, cargaDelAviso } from '@/lib/reminders'

const endpoint = 'https://fcm.googleapis.com/fcm/send/movil'
const prueba = '10000000-0000-4000-8000-000000000001'
const fila = { user_id: 'propietaria', endpoint, p256dh: 'publica-guardada', auth: 'secreto-guardado' }

function baseDePrueba(filas = [fila], fallo = false) {
  const consultas: URL[] = []
  const cliente = createClient('https://ejemplo.supabase.co', 'anon', {
    auth: { persistSession: false },
    global: { fetch: async entrada => {
      const url = new URL(String(entrada))
      consultas.push(url)
      if (fallo) return Response.json({ message: 'Fallo de lectura' }, { status: 500 })
      return Response.json(filas.filter(f => `eq.${f.user_id}` === url.searchParams.get('user_id') && `eq.${f.endpoint}` === url.searchParams.get('endpoint')))
    } },
  })
  return { cliente, consultas }
}

test('una prueba usa las claves guardadas y consulta solo el dispositivo de la propia cuenta', async () => {
  const { cliente, consultas } = baseDePrueba()
  const enviados: unknown[] = []
  const resultado = await enviarPruebaDeAviso(cliente, 'propietaria', endpoint, prueba, async (sub, payload) => {
    enviados.push(sub, JSON.parse(payload))
    return { statusCode: 201 }
  })
  expect(consultas).toHaveLength(1)
  expect(consultas[0].searchParams.get('user_id')).toBe('eq.propietaria')
  expect(consultas[0].searchParams.get('endpoint')).toBe(`eq.${endpoint}`)
  expect(enviados).toEqual([
    { endpoint, keys: { p256dh: fila.p256dh, auth: fila.auth } },
    expect.objectContaining({ prueba, url: '/settings?seccion=cuenta' }),
  ])
  expect(resultado).toEqual({ estado: 200, aceptada: true })
  expect(resultado).not.toHaveProperty('recibida')
})

// Con el contenido oculto en ese dispositivo, la prueba se ve como se verán los
// avisos: genérica. El id de la prueba se conserva, que es lo que confirma que llegó.
test('con el contenido oculto, la prueba llega genérica y sigue confirmándose', async () => {
  const { cliente } = baseDePrueba([{ ...fila, hide_content: true } as typeof fila])
  const cargas: Record<string, unknown>[] = []
  await enviarPruebaDeAviso(cliente, 'propietaria', endpoint, prueba, async (_sub, payload) => {
    cargas.push(JSON.parse(payload))
    return { statusCode: 201 }
  })
  expect(cargas).toEqual([{ title: 'Farpi', body: 'Tienes un recordatorio de Farpi.', url: '/settings?seccion=cuenta', prueba }])
})

test('conocer el endpoint de otra cuenta no permite enviarle una prueba', async () => {
  const { cliente } = baseDePrueba([{ ...fila, user_id: 'otra' }])
  let enviados = 0
  expect((await enviarPruebaDeAviso(cliente, 'propietaria', endpoint, prueba, async () => { enviados++ })).estado).toBe(404)
  expect(enviados).toBe(0)
})

test('rechaza direcciones ajenas a push e identificadores inválidos antes de consultar', async () => {
  const { cliente, consultas } = baseDePrueba()
  for (const [direccion, id] of [['https://localhost/secreto', prueba], [endpoint, 'suelto'], [null, prueba], [endpoint, {}]]) {
    expect((await enviarPruebaDeAviso(cliente, 'propietaria', direccion, id, async () => { throw Error('No debe enviar') })).estado).toBe(400)
  }
  expect(consultas).toHaveLength(0)
})

test('un fallo al consultar impide el envío', async () => {
  const { cliente } = baseDePrueba([], true)
  let enviados = 0
  expect((await enviarPruebaDeAviso(cliente, 'propietaria', endpoint, prueba, async () => { enviados++ })).estado).toBe(500)
  expect(enviados).toBe(0)
})

for (const codigo of [404, 410, 403, 503]) {
  test(`no confunde un rechazo ${codigo} del proveedor con una prueba aceptada`, async () => {
    const { cliente } = baseDePrueba()
    const resultado = await enviarPruebaDeAviso(cliente, 'propietaria', endpoint, prueba, async () => { throw { statusCode: codigo } })
    expect(resultado.estado).toBe(codigo === 404 || codigo === 410 ? 410 : 502)
    expect(resultado.aceptada).toBeUndefined()
  })
}

// El worker de producción: un 201 del proveedor no sirve como confirmación.
function prepararWorker(mostrar: (titulo: string, opciones: Record<string, unknown>) => Promise<void>) {
  const escuchas: Record<string, (evento: unknown) => void> = {}
  const mensajes: unknown[] = []
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    self: {
      addEventListener: (tipo: string, accion: (evento: unknown) => void) => { escuchas[tipo] = accion },
      registration: { showNotification: mostrar },
      clients: { matchAll: async () => [{ postMessage: (mensaje: unknown) => mensajes.push(mensaje) }] },
    },
  })
  return { mensajes, push: (payload: unknown) => new Promise<void>((resolve, reject) => {
    escuchas.push({ data: { json: () => payload }, waitUntil: (tarea: Promise<void>) => tarea.then(resolve, reject) })
  }) }
}

test('el worker confirma la prueba después de solicitar mostrarla', async () => {
  let mostrar!: () => void
  const worker = prepararWorker(() => new Promise<void>(resolve => { mostrar = resolve }))
  const tarea = worker.push({ title: 'Prueba', prueba })
  expect(worker.mensajes).toEqual([])
  mostrar()
  await tarea
  expect(worker.mensajes).toEqual([{ tipo: 'farpi:prueba-avisos', prueba }])
})

test('si el sistema rechaza mostrar la prueba, el worker distingue el fallo de la falta de recepción', async () => {
  const worker = prepararWorker(async () => { throw Error('Permiso bloqueado') })
  await worker.push({ prueba })
  expect(worker.mensajes).toEqual([{ tipo: 'farpi:prueba-avisos-no-mostrada', prueba }])
  await expect(worker.push({ title: 'Aviso normal' })).rejects.toThrow('Permiso bloqueado')
  expect(worker.mensajes).toHaveLength(1)
})

test('los avisos habituales siguen mostrándose sin generar confirmaciones de prueba', async () => {
  let mostrados = 0
  const worker = prepararWorker(async () => { mostrados++ })
  await worker.push({ title: 'Dentista', body: 'Dentro de media hora', url: '/calendar' })
  expect(mostrados).toBe(1)
  expect(worker.mensajes).toEqual([])
})

test('el resumen de la mañana llega al móvil con el icono y las horas delante, sin banner', async () => {
  const mostrados: { titulo: string; opciones: Record<string, unknown> }[] = []
  const worker = prepararWorker(async (titulo, opciones) => { mostrados.push({ titulo, opciones }) })
  const resumen = avisoDelDia({
    felicitacion: '',
    planes: [
      { titulo: 'Reunión de vecinos', empiezaEn: '2026-06-17T16:30:00Z' },
      { titulo: 'Pediatra de Cris', empiezaEn: '2026-06-17T08:30:00Z' },
    ],
    tareas: 2,
    documentosVencidos: 0,
    documentosPorVencer: 0,
  }, new Date('2026-06-17T05:00:00Z'), 'Europe/Madrid')
  const carga = { ...resumen, url: '/home', tipo: 'dia' as const }
  await worker.push(cargaDelAviso(carga, false))
  await worker.push({ title: 'Hoy · Miércoles 17', body: 'Hoy Leo cumple 5 años.', url: '/home', tipo: 'cumple' })
  await worker.push({ title: 'Dentista', body: 'En 30 minutos, a las 16:30.', url: '/calendar', tipo: 'evento' })
  await worker.push({ title: 'Prueba de avisos', url: '/settings?seccion=cuenta' })
  await worker.push(cargaDelAviso(carga, true))

  expect(mostrados.map(m => m.titulo)).toEqual(['Hoy · Miércoles 17', '🎂 Hoy · Miércoles 17', '⏰ Dentista', 'Prueba de avisos', 'Farpi'])
  expect(mostrados[0].opciones).toMatchObject({
    body: '10:30 Pediatra de Cris · 18:30 Reunión de vecinos · 2 tareas pendientes',
    icon: '/icon-192.png',
    badge: '/icon-badge-96.png',
    data: { url: '/home' },
  })
  expect(mostrados[4].opciones.body).toBe('Tienes un recordatorio de Farpi.')
  for (const aviso of mostrados) expect(aviso.opciones.image).toBeUndefined()
  for (const aviso of mostrados.slice(0, 2)) {
    expect(aviso.opciones).toMatchObject({ tag: 'farpi-dia', renotify: true })
  }
  // Dos planes a la misma hora no pueden taparse entre sí.
  for (const suelto of mostrados.slice(2)) {
    expect(suelto.opciones.tag).toBeUndefined()
  }
})

test.describe('confirmación en el dispositivo', () => {
  const originales = new Map<string, PropertyDescriptor | undefined>()
  function reemplazar(nombre: string, valor: unknown) {
    if (!originales.has(nombre)) originales.set(nombre, Object.getOwnPropertyDescriptor(globalThis, nombre))
    Object.defineProperty(globalThis, nombre, { configurable: true, writable: true, value: valor })
  }
  test.afterEach(() => {
    for (const [nombre, descriptor] of originales) {
      if (descriptor) Object.defineProperty(globalThis, nombre, descriptor)
      else Reflect.deleteProperty(globalThis, nombre)
    }
    originales.clear()
  })

  function prepararNavegador(confirmar: boolean | 'no-mostrada', rechazar = false) {
    const peticiones: { url: string; cuerpo: Record<string, unknown> }[] = []
    const worker = new EventTarget()
    const registro = { pushManager: { getSubscription: async () => ({ endpoint, toJSON: () => ({ endpoint, keys: { p256dh: 'actual', auth: 'actual' } }) }) } }
    Object.assign(worker, { register: async () => registro, ready: Promise.resolve(registro) })
    reemplazar('window', { PushManager: {}, Notification: {} })
    reemplazar('navigator', { serviceWorker: worker })
    reemplazar('Notification', { permission: 'granted' })
    const temporizador = globalThis.setTimeout
    reemplazar('setTimeout', (accion: () => void, tiempo: number) => temporizador(accion, tiempo === 20_000 ? 25 : tiempo))
    reemplazar('fetch', async (url: string, opciones: RequestInit) => {
      const cuerpo = JSON.parse(String(opciones.body))
      peticiones.push({ url, cuerpo })
      if (url.endsWith('/test')) {
        // Una confirmación anterior o de otra pestaña no demuestra nada.
        worker.dispatchEvent(new MessageEvent('message', { data: { tipo: 'farpi:prueba-avisos', prueba: 'otra' } }))
        if (confirmar) {
          const tipo = confirmar === 'no-mostrada' ? 'farpi:prueba-avisos-no-mostrada' : 'farpi:prueba-avisos'
          worker.dispatchEvent(new MessageEvent('message', { data: { tipo, prueba: cuerpo.prueba } }))
        }
        if (rechazar) return Response.json({ error: 'Prueba rechazada' }, { status: 502 })
      }
      return Response.json({ aceptada: true })
    })
    return peticiones
  }

  test('repara las claves del dispositivo y espera su confirmación concreta', async () => {
    const peticiones = prepararNavegador(true)
    expect(await probarAvisos()).toBe('recibida')
    expect(peticiones.map(p => p.url)).toEqual(['/api/push', '/api/push/test'])
    expect(peticiones[0].cuerpo).toEqual({ endpoint, keys: { p256dh: 'actual', auth: 'actual' } })
    expect(peticiones[1].cuerpo.endpoint).toBe(endpoint)
  })

  test('la aceptación HTTP y una confirmación ajena nunca se dan por recepción', async () => {
    prepararNavegador(false)
    expect(await probarAvisos()).toBe('sin-confirmacion')
  })

  test('el rechazo de Android al mostrar la prueba da un resultado distinto', async () => {
    prepararNavegador('no-mostrada')
    expect(await probarAvisos()).toBe('no-mostrada')
  })

  test('la prueba se rinde si el registro del worker no responde', async () => {
    reemplazar('navigator', { serviceWorker: { register: () => new Promise(() => {}) } })
    const temporizador = globalThis.setTimeout
    reemplazar('setTimeout', (accion: () => void) => temporizador(accion, 0))
    await expect(probarAvisos()).rejects.toThrow(/Recarga la página/)
  })

  test('conserva el error del servidor sin presentarlo como prueba enviada', async () => {
    prepararNavegador(false, true)
    await expect(probarAvisos()).rejects.toThrow('Prueba rechazada')
  })
})

test('cada carga repara el alta aunque la pestaña conserve la marca antigua', async () => {
  const codigo = ts.transpileModule(readFileSync('src/lib/push.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const peticiones: unknown[] = []
  const suscripcion = { toJSON: () => ({ endpoint, keys: { auth: 'actual', p256dh: 'actual' } }) }
  const serviceWorker = {
    getRegistration: async () => ({ active: true, pushManager: { getSubscription: async () => suscripcion } }),
  }
  function cargarApp(apagada = false) {
    const exports = {} as Pick<typeof import('@/lib/push'), 'sincronizarPush'>
    runInNewContext(codigo, {
      exports,
      require: (ruta: string) => ({
        './supabase/env': { IS_DEMO_MODE: false },
        './supabase-repos/api-farpi': { pedirApi: async (url: string, cuerpo: unknown) => { peticiones.push({ url, cuerpo }) } },
      })[ruta] ?? {},
      window: { PushManager: {}, Notification: {} },
      navigator: { serviceWorker },
      Notification: { permission: 'granted' },
      localStorage: { getItem: () => apagada ? '1' : null },
      sessionStorage: { getItem: () => '1' },
      process: { env: { NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'publica-de-prueba' } },
    })
    return exports
  }

  const primeraCarga = cargarApp()
  await Promise.all([primeraCarga.sincronizarPush(), primeraCarga.sincronizarPush()])
  await primeraCarga.sincronizarPush()
  expect(peticiones).toEqual([{ url: '/api/push', cuerpo: suscripcion.toJSON() }])
  await cargarApp().sincronizarPush()
  expect(peticiones).toHaveLength(2)
  await cargarApp(true).sincronizarPush()
  expect(peticiones).toHaveLength(2)
})
