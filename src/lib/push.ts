import { IS_DEMO_MODE } from './supabase/env'
import { pedirApi } from './supabase-repos/api-farpi'
import { PREFERENCIAS_POR_DEFECTO, type PreferenciasDeAvisos } from './reminders'
import { textosDelNavegador } from './i18n'

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ''

/**
 * Los servidores de push que existen. Todo lo demás no se guarda.
 *
 * Una suscripción es una **URL que el servidor de Farpi visita**: el cron le hace
 * un POST a cada una, todos los días. Sin esta lista, cualquiera de la familia
 * podía dejar apuntada una dirección cualquiera y convertir el cron en un
 * mensajero: pedirle que llame a un servicio interno, a una IP de la red privada
 * de Vercel o a un sitio de fuera que solo quiere saber que alguien llamó. No es
 * un agujero grande —hace falta sesión, y el cuerpo va cifrado con las claves del
 * navegador— pero el cron no tiene por qué visitar más que estos cuatro sitios.
 *
 * El endpoint lo da el navegador, no la persona, así que la lista es la de los
 * cuatro que reparten push en la web:
 *
 *   Chrome, Edge y los Chromium   fcm.googleapis.com
 *   Firefox                       updates.push.services.mozilla.com
 *   Safari, iOS incluido          web.push.apple.com
 *   Edge antiguo (WNS)            wns2-….notify.windows.com
 *
 * Si un día aparece un navegador con su propio servidor, el síntoma será que a
 * esa persona no le llegan los avisos y en el log queda su host: se añade aquí.
 * Es el precio de la lista blanca, y es el mismo criterio que `PUBLIC_ROUTES` o
 * que el `connect-src` de la CSP —se nombra lo que vale, no lo que no—.
 */
const HOSTS_DE_PUSH = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com',
]

/** WNS reparte por región, así que el host lleva delante el centro de datos. */
const SUFIJO_WNS = '.notify.windows.com'

/** Ninguna URL de push real se acerca; el tope está para que no entre una barbaridad. */
const MAX_LARGO_ENDPOINT = 1000

/**
 * Dispositivos con avisos por cuenta (27-12-2026). Una familia usa dos o tres; diez
 * deja sitio a navegadores viejos que aún no han caducado, y frena que una sesión
 * dé de alta cientos de direcciones que el cron visitaría cada día.
 */
export const MAX_SUSCRIPCIONES_POR_CUENTA = 10

/**
 * ¿Es esto la dirección de un servidor de push de verdad?
 *
 * Pura y aquí —y no dentro de la ruta API— porque es una regla que hay que poder
 * probar sin levantar nada, y porque el día que se añada un host se toca un solo
 * sitio.
 */
export function endpointDePushValido(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string' || endpoint.length > MAX_LARGO_ENDPOINT) return false

  let url: URL
  try {
    url = new URL(endpoint)
  } catch {
    return false
  }

  // `https:` y nada más. Un `http:` no lo emite ningún navegador, y los esquemas
  // raros —`file:`, `data:`— son justo lo que se está cerrando.
  if (url.protocol !== 'https:') return false

  return (
    HOSTS_DE_PUSH.includes(url.hostname) ||
    // Con el punto delante, para que `malonotify.windows.com` no cuele.
    url.hostname.endsWith(SUFIJO_WNS)
  )
}

/**
 * Las dos claves con las que se cifra el aviso, tal y como las escribe el
 * navegador: base64url, la pública de 65 bytes y el secreto de 16.
 *
 * No se comprueba el largo exacto que tendrían al descodificar, sino un margen:
 * lo que importa aquí es que sea base64url y de un tamaño sensato, porque una
 * clave con la forma correcta y el contenido equivocado la rechaza igual
 * `web-push` al cifrar. Lo que esto evita es guardar una fila que no puede
 * funcionar y que el cron contará como fallo todos los días sin que nadie sepa
 * por qué.
 */
export function clavesDePushValidas(
  keys: { p256dh?: string; auth?: string } | undefined,
): keys is { p256dh: string; auth: string } {
  if (!keys) return false
  const { p256dh, auth } = keys
  const base64url = /^[A-Za-z0-9_-]+=*$/
  return (
    typeof p256dh === 'string' && p256dh.length >= 80 && p256dh.length <= 120 && base64url.test(p256dh) &&
    typeof auth === 'string' && auth.length >= 16 && auth.length <= 32 && base64url.test(auth)
  )
}

/** El navegador soporta Service Worker + Push + Notification. */
export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

/** Hay backend real y clave VAPID: las notificaciones pueden activarse. */
export function pushConfigured(): boolean {
  return !IS_DEMO_MODE && VAPID_PUBLIC_KEY.length > 0
}

export function currentPermission(): NotificationPermission | 'unsupported' {
  if (!pushSupported()) return 'unsupported'
  return Notification.permission
}

/**
 * Un iPhone que todavía no tiene Farpi en la pantalla de inicio.
 *
 * iOS solo da push a las apps instaladas (16.4+), así que en una pestaña normal
 * de Safari `PushManager` no existe y `pushSupported()` dice que no. Sin
 * distinguir este caso, la tarjeta de Ajustes le suelta a media familia que su
 * navegador no admite notificaciones, cuando lo que hace falta es instalarla.
 */
export function iosSinInstalar(): boolean {
  if (typeof window === 'undefined') return false

  const esIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    // iPadOS se hace pasar por escritorio; lo delata que tenga táctil.
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)

  const instalada =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true

  return esIOS && !instalada
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const normalized = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(normalized)
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i)
  return output
}

/** Cuánto se espera a que el service worker quede activo antes de rendirse. */
const ESPERA_SW_MS = 10_000

/**
 * El service worker, listo y con límite de paciencia.
 *
 * `navigator.serviceWorker.ready` tiene una trampa: si no hay ningún worker
 * activado en el scope, la promesa se queda **pendiente para siempre**. No
 * rechaza, así que no hay `catch` que valga y el botón de Ajustes se quedaba en
 * "Guardando…" hasta recargar, sin decir qué pasaba. Aquí se corrige por los dos
 * lados: se asegura el registro —`register()` es idempotente, si ya existe
 * devuelve el mismo y no reinstala nada— y la espera lleva reloj.
 */
async function registroListo(): Promise<ServiceWorkerRegistration> {
  let reloj: ReturnType<typeof setTimeout>
  const seAcabaElTiempo = new Promise<never>((_, reject) => {
    reloj = setTimeout(
      () => reject(new Error(textosDelNavegador().ajustes.recordatorios.sinServiceWorker)),
      ESPERA_SW_MS,
    )
  })

  try {
    const listo = navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready)
    return await Promise.race([listo, seAcabaElTiempo])
  } finally {
    clearTimeout(reloj!)
  }
}

/**
 * Que alguien **apagó a mano** los avisos en este navegador.
 *
 * Hace falta desde que la app repara sola la suscripción al abrirse
 * (`sincronizarPush`, 28-09-2026): el permiso del navegador sigue concedido
 * después de pulsar «Desactivar», y sin esta marca la reparación volvería a
 * suscribir a quien acaba de decir que no. Cerrar sesión **no** la pone: eso no
 * es apagar los avisos, es salir, y al volver a entrar tienen que volver solos.
 *
 * En `localStorage` porque es de este navegador y de nadie más, que es justo lo
 * que es una suscripción. Si no se puede leer, cuenta como no apagado.
 */
const CLAVE_APAGADOS = 'farpi_avisos_apagados'

function apagadosAMano(): boolean {
  try {
    return localStorage.getItem(CLAVE_APAGADOS) === '1'
  } catch {
    return false
  }
}

function marcarApagados(apagados: boolean): void {
  try {
    if (apagados) localStorage.setItem(CLAVE_APAGADOS, '1')
    else localStorage.removeItem(CLAVE_APAGADOS)
  } catch {
    // Sin almacenamiento, lo peor es que la reparación vuelva a suscribir.
  }
}

/**
 * ¿Se le ofrece a esta persona activar los avisos desde Inicio?
 *
 * Solo cuando **nunca se le ha preguntado** (`default`): con el permiso concedido
 * ya se ocupa `sincronizarPush`, y con el denegado pulsar no serviría de nada —el
 * navegador no vuelve a preguntar—, así que insistir sería ruido. Pura y aquí para
 * poder probarla sin navegador.
 */
export function ofrecerAvisos(estado: {
  soportado: boolean
  configurado: boolean
  permiso: NotificationPermission | 'unsupported'
  descartado: boolean
}): boolean {
  return estado.soportado && estado.configurado && estado.permiso === 'default' && !estado.descartado
}

const CLAVE_OFERTA_DESCARTADA = 'farpi_oferta_avisos_descartada'

/** Que dijo «Ahora no» a la tarjeta de Inicio. Ajustes sigue ahí para cuando quiera. */
export function ofertaDeAvisosDescartada(): boolean {
  try {
    return localStorage.getItem(CLAVE_OFERTA_DESCARTADA) === '1'
  } catch {
    return false
  }
}

export function descartarOfertaDeAvisos(): void {
  try {
    localStorage.setItem(CLAVE_OFERTA_DESCARTADA, '1')
  } catch {
    // Sin almacenamiento, la tarjeta volverá a salir: es lo peor que pasa.
  }
}

// Una vez por carga de la app. sessionStorage sobrevive a una recarga y podía
// impedir que volviéramos a guardar una suscripción perdida después del último éxito.
let sincronizada = false
let sincronizando = false

/**
 * Deja este dispositivo suscrito **sin preguntar nada**, si ya dio permiso.
 *
 * Es lo que hace que los avisos funcionen como si fueran de la cuenta y no del
 * aparato (28-09-2026). El permiso es del navegador y hay que darlo una vez en
 * cada uno, y eso no tiene arreglo. Pero la suscripción se perdía sin avisar: el
 * cron borra la que el servidor de push da por muerta, el navegador la renueva
 * cuando quiere y cerrar sesión la quita. Hasta hoy, la única forma de recuperarla
 * era darse cuenta de que no llegaba nada y pulsar «Activar» en Ajustes. Ahora cada
 * vez que se abre la app, si el permiso está concedido y nadie los apagó, se
 * vuelve a guardar la suscripción de este navegador. El alta es un `upsert` por
 * `endpoint`, así que repetirla no duplica nada.
 *
 * **No registra el service worker**: si no hay uno activo —en `npm run dev`, que
 * no lo registra a propósito, o en la primera visita— no hace nada, y lo hará la
 * próxima vez. Y **no falla nunca en voz alta**: es mantenimiento de fondo, y un
 * `console.error` aquí tumbaría `e2e/runtime.spec.ts`.
 */
export async function sincronizarPush(): Promise<void> {
  if (sincronizada || sincronizando) return
  sincronizando = true
  try {
    if (!pushSupported() || !pushConfigured()) return
    if (Notification.permission !== 'granted' || apagadosAMano()) return

    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration?.active) return
    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
      }))

    const json = subscription.toJSON()
    await pedirApi('/api/push', { endpoint: json.endpoint, keys: json.keys })
    sincronizada = true
  } catch {
    // Se reintenta la próxima vez que se abra la app.
  } finally {
    sincronizando = false
  }
}

/**
 * Al cerrar sesión, este dispositivo deja de recibir los avisos de esa cuenta.
 *
 * Hasta el 28-09-2026 no se hacía, y en un móvil compartido quien entraba después
 * seguía recibiendo los avisos de la cuenta anterior. Solo se borra la fila del
 * servidor: la suscripción del navegador se queda, para que al volver a entrar
 * `sincronizarPush` la guarde otra vez con la cuenta que entre.
 *
 * Tiene que ir **antes** de cerrar la sesión, porque la ruta la pide. Y con reloj:
 * salir no puede quedarse esperando a una red lenta.
 *
 * **Si el servidor no confirma la baja, se cancela también la del navegador**
 * (28-12-2026). Antes la fila se quedaba «hasta que el navegador dejara de existir», y
 * mientras tanto un móvil compartido seguía recibiendo el resumen de la familia de la
 * cuenta que había salido. Cancelada aquí, el servicio de entrega contesta 410 al
 * siguiente envío y el cron borra la fila (`enviarNotificacion`). Lo que se pierde es
 * que, al volver a entrar, los avisos de este dispositivo hay que activarlos otra vez.
 */
export async function darDeBajaEsteDispositivo(): Promise<void> {
  sincronizada = false
  try {
    if (!pushSupported() || !pushConfigured()) return
    const registration = await navigator.serviceWorker.getRegistration()
    const subscription = await registration?.pushManager.getSubscription()
    if (!subscription) return
    const confirmada = await Promise.race([
      pedirApi('/api/push', { endpoint: subscription.endpoint }, 'DELETE').then(() => true, () => false),
      new Promise<boolean>(resolve => setTimeout(() => resolve(false), 3000)),
    ])
    if (!confirmada) await subscription.unsubscribe().catch(() => false)
  } catch {
    // Salir tiene que funcionar igual.
  }
}

/** Pide permiso, se suscribe a push y guarda la suscripción en el backend. */
export async function enablePush(): Promise<void> {
  const r = textosDelNavegador().ajustes.recordatorios
  if (!pushSupported()) throw new Error(r.noAdmite)
  if (!pushConfigured()) throw new Error(r.noConfiguradas)

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error(r.permisoDenegado)

  const registration = await registroListo()
  const existing = await registration.pushManager.getSubscription()
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
    }))

  const json = subscription.toJSON()
  // Por `pedirApi` y no con un `fetch` a pelo: sin sesión, el proxy contesta 307 a
  // `/auth/login` antes de que la ruta llegue a devolver su 401, `fetch` sigue el
  // redirect y lo que vuelve es un 200 con el HTML del login. Mirando `res.ok` —que
  // es lo que se hacía— la app daba por guardada una suscripción que no existía, y
  // el botón se quedaba en «Desactivar notificaciones» para siempre sin recibir un
  // aviso jamás. `pedirApi` lo detecta por `res.redirected`.
  await pedirApi('/api/push', { endpoint: json.endpoint, keys: json.keys })
  marcarApagados(false)
}

/**
 * ¿Está este dispositivo suscrito **de verdad**, y qué avisos quiere?
 *
 * Son dos preguntas y hay que hacer las dos: si el navegador tiene suscripción, y
 * si el servidor la tiene guardada. Fiarse solo de la primera —lo que hacía la
 * tarjeta de Ajustes— enseña «activado» en un móvil que no va a recibir nada,
 * porque el cron borra las suscripciones que el servidor de push da por muertas y
 * porque un alta pudo no llegar a guardarse.
 *
 * Si la consulta falla, la respuesta es «inactivo»: quien llama enseñará «Activar»,
 * y pulsarlo repara la situación en vez de dejarla como estaba.
 */
export async function estadoDeAvisos(): Promise<{ activo: boolean; preferencias: PreferenciasDeAvisos }> {
  const inactivo = { activo: false, preferencias: PREFERENCIAS_POR_DEFECTO }
  if (!pushSupported() || !pushConfigured()) return inactivo

  const registration = await registroListo()
  const subscription = await registration.pushManager.getSubscription()
  if (!subscription) return inactivo

  try {
    const { endpoints, preferencias } = await pedirApi<{
      endpoints: string[]
      preferencias?: Record<string, PreferenciasDeAvisos>
    }>('/api/push', undefined, 'GET')
    if (!endpoints.includes(subscription.endpoint)) return inactivo
    return { activo: true, preferencias: preferencias?.[subscription.endpoint] ?? PREFERENCIAS_POR_DEFECTO }
  } catch {
    return inactivo
  }
}

/** Guarda qué avisos quiere este dispositivo. Lanza si no se pudo: quien llama deshace el interruptor. */
export async function guardarPreferenciasDeAvisos(cambios: Partial<PreferenciasDeAvisos>): Promise<void> {
  const registration = await registroListo()
  const subscription = await registration.pushManager.getSubscription()
  if (!subscription) throw new Error('Este dispositivo no tiene los avisos activados')
  await pedirApi('/api/push', { endpoint: subscription.endpoint, preferencias: cambios }, 'PATCH')
}

export type ResultadoPruebaAvisos = 'recibida' | 'no-mostrada' | 'sin-confirmacion'

/** Espera el resultado del worker de este navegador tras la aceptación del proveedor. */
export async function probarAvisos(): Promise<ResultadoPruebaAvisos> {
  const registration = await registroListo()
  const subscription = await registration.pushManager.getSubscription()
  if (!subscription || currentPermission() !== 'granted') throw new Error(textosDelNavegador().ajustes.recordatorios.activarAntesDeProbar)

  // Repara también las claves guardadas, sin cambiar las preferencias del dispositivo.
  const json = subscription.toJSON()
  await pedirApi('/api/push', { endpoint: json.endpoint, keys: json.keys })
  const prueba = crypto.randomUUID()
  let confirmar: (valor: ResultadoPruebaAvisos) => void
  let reloj: ReturnType<typeof setTimeout>
  const recibida = new Promise<ResultadoPruebaAvisos>(resolve => {
    confirmar = resolve
    reloj = setTimeout(() => resolve('sin-confirmacion'), 20_000)
  })
  const escuchar = (event: MessageEvent) => {
    if (event.data?.prueba !== prueba) return
    if (event.data.tipo === 'farpi:prueba-avisos') confirmar('recibida')
    if (event.data.tipo === 'farpi:prueba-avisos-no-mostrada') confirmar('no-mostrada')
  }
  navigator.serviceWorker.addEventListener('message', escuchar)
  try {
    await pedirApi('/api/push/test', { endpoint: subscription.endpoint, prueba })
    return await recibida
  } finally {
    clearTimeout(reloj!)
    navigator.serviceWorker.removeEventListener('message', escuchar)
  }
}

/** Cancela la suscripción local y la borra del backend. */
export async function disablePush(): Promise<void> {
  if (!pushSupported()) return
  // Mismo motivo que al activar: desactivar también se colgaba sin decir nada.
  // Antes que nada: aunque falle lo de abajo, la reparación de fondo no tiene que
  // volver a suscribir a quien ha dicho que no.
  marcarApagados(true)
  const registration = await registroListo()
  const subscription = await registration.pushManager.getSubscription()
  if (!subscription) return
  // El fallo se traga a propósito, como siempre: lo que importa es que el navegador
  // deje de estar suscrito, y una fila que sobreviva en la base se limpia sola —el
  // primer envío del cron a una suscripción ya cancelada devuelve 410 y la borra—.
  await pedirApi('/api/push', { endpoint: subscription.endpoint }, 'DELETE').catch(() => {})
  await subscription.unsubscribe()
}
