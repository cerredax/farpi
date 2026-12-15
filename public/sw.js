// Service worker de Farpi — caché offline básica.
// Estrategias:
//  - Navegaciones: network-first con fallback a /offline.
//  - Estáticos (_next/static, iconos): stale-while-revalidate.
//  - API, /auth y peticiones cross-origin (Supabase): siempre red.

// La numeración arranca de cero con el nombre nuevo (31-08-2026). Da igual el
// número: lo único que importa es que la cadena cambie, así que el `activate` de
// abajo barre la caché vieja de todos los móviles que ya tenían la app instalada.
//
// **Son dos cachés y no una desde el 03-09-2026**, y es lo que hace posible
// vaciar al cerrar sesión sin romper nada. Lo que se guarda de una navegación es
// una página que se vio **con la sesión abierta**, así que al salir no tiene por
// qué quedarse en el disco de nadie; lo estático y el precache no son de nadie y
// se quedan. Con una sola caché había que elegir entre dejar las páginas o
// llevarse por delante `/offline` —que solo se repone en el `install`, es decir en
// la siguiente versión del worker— y quedarse sin fallback de sin conexión hasta
// entonces.
// v2 el 28-09-2026: `manifest.json`, que va en el precache, ganó `id`, `scope` y
// las capturas para Google Play.
const CACHE_PAGINAS = 'farpi-paginas-v2'
const CACHE_ESTATICOS = 'farpi-estaticos-v2'
/** Las que valen ahora. El `activate` borra toda caché que no esté aquí. */
const CACHES_VIGENTES = [CACHE_PAGINAS, CACHE_ESTATICOS]
const OFFLINE_URL = '/offline'
const PRECACHE = ['/offline', '/manifest.json', '/icon-192.png', '/icon-512.png']

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_ESTATICOS)
      .then(cache => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => !CACHES_VIGENTES.includes(k)).map(k => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  )
})

// Cerrar sesión vacía las páginas cacheadas. Lo pide la propia app —`signOut` en
// `src/lib/supabase/client.ts`— porque es ella la que sabe que se está saliendo;
// aquí solo se sabe hacer. Se contesta siempre, incluso si falla, para que el
// `signOut` no se quede esperando a un worker que no puede.
self.addEventListener('message', event => {
  if (event.data !== 'farpi:vaciar-paginas') return
  const responder = ok => event.source && event.source.postMessage({ vaciado: ok })
  caches.delete(CACHE_PAGINAS).then(responder, () => responder(false))
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/auth')) return

  // Navegaciones: intenta red, cachea la respuesta y cae a /offline si falla.
  // Solo se guarda lo que salió bien: desde que existe la pantalla de "Farpi no
  // está disponible" (un 503 servido en la URL que pediste), cachear cualquier
  // respuesta dejaría la avería pegada a /home hasta la siguiente visita buena.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(res => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE_PAGINAS).then(cache => cache.put(request, copy))
          }
          return res
        })
        .catch(() => caches.match(request).then(cached => cached || caches.match(OFFLINE_URL))),
    )
    return
  }

  // Estáticos: sirve de caché al instante y refresca en segundo plano.
  const isStatic =
    url.pathname.startsWith('/_next/static') ||
    url.pathname.startsWith('/icon') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg')

  if (isStatic) {
    event.respondWith(
      caches.match(request).then(cached => {
        const network = fetch(request)
          .then(res => {
            const copy = res.clone()
            caches.open(CACHE_ESTATICOS).then(cache => cache.put(request, copy))
            return res
          })
          .catch(() => cached)
        return cached || network
      }),
    )
  }
})

// ── Notificaciones push ─────────────────────────────────────────
// El servidor envía { title, body, url, tipo }. Mostramos la notificación
// y, al pulsarla, enfocamos una pestaña abierta o abrimos la app.
//
// El título no lleva «Farpi»: el sistema ya enseña de quién es el aviso (el icono
// y, según el navegador, el nombre de la página), y repetirlo le quita un renglón
// al título que importa. Lo que sí se pone es un emoji por tipo de aviso, que es
// lo que se reconoce de un vistazo en la pantalla de bloqueo.
const EMOJI_POR_TIPO = { dia: '☀️', cumple: '🎂', evento: '⏰' }
// Los dos resúmenes de la mañana llevan la imagen de marca al desplegarse; el aviso
// de un plan no: es de última hora, y ahí lo único que importa es qué y cuándo.
const RESUMENES = ['dia', 'cumple']

self.addEventListener('push', event => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { body: event.data ? event.data.text() : '' }
  }
  const emoji = EMOJI_POR_TIPO[payload.tipo]
  const titulo = payload.title || 'Farpi'
  const title = emoji ? `${emoji} ${titulo}` : titulo
  const options = {
    body: payload.body || '',
    icon: '/icon-192.png',
    lang: 'es',
    timestamp: Date.now(),
    vibrate: [120, 60, 120],
    // El resumen de las siete sustituye al de ayer si sigue sin abrir, en vez de
    // apilarse debajo; `renotify` hace que el de hoy suene igualmente.
    ...(RESUMENES.includes(payload.tipo)
      ? { tag: 'farpi-dia', renotify: true, image: '/aviso-banner.png' }
      : {}),
    // El badge no es el icono: es la marca monocroma de la barra de estado de
    // Android, que el sistema tiñe usando solo el canal alfa. Con `icon-192`
    // —lo que había hasta el 15-09-2026— lo que quedaba arriba era la silueta
    // de la caja del icono, un cuadrado redondeado con la casa perdida dentro.
    badge: '/icon-badge-96.png',
    data: { url: payload.url || '/home' },
  }
  event.waitUntil((async () => {
    const prueba = typeof payload.prueba === 'string' ? payload.prueba : null
    let tipo = 'farpi:prueba-avisos'
    try {
      await self.registration.showNotification(title, options)
    } catch (error) {
      if (!prueba) throw error
      tipo = 'farpi:prueba-avisos-no-mostrada'
    }
    if (!prueba) return
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const ventana of ventanas) {
      ventana.postMessage({ tipo, prueba })
    }
  })())
})

// El navegador puede renovar la suscripción cuando quiere (Chrome lo hace de vez
// en cuando) y hasta el 28-09-2026 nadie se enteraba: el servidor seguía con la
// dirección vieja, el cron recibía un 410, la borraba y ese móvil se quedaba sin
// avisos sin decir nada. Aquí se guarda la nueva en cuanto aparece. La vieja no
// hace falta borrarla: el primer envío le da 410 y el cron la limpia.
//
// Va con las cookies de la sesión, como cualquier petición a la propia app. Si no
// hay sesión o falla, no pasa nada grave: la app la repara al abrirse
// (`sincronizarPush` en `src/lib/push.ts`).
self.addEventListener('pushsubscriptionchange', event => {
  event.waitUntil((async () => {
    try {
      const nueva = event.newSubscription ||
        (event.oldSubscription && event.oldSubscription.options
          ? await self.registration.pushManager.subscribe(event.oldSubscription.options)
          : null)
      if (!nueva) return
      const json = nueva.toJSON()
      await fetch('/api/push', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
      })
    } catch {
      // La reparación de la app lo cubre la próxima vez que se abra.
    }
  })())
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const target = (event.notification.data && event.notification.data.url) || '/home'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientsList => {
      for (const client of clientsList) {
        if (client.url.includes(target) && 'focus' in client) return client.focus()
      }
      if (self.clients.openWindow) return self.clients.openWindow(target)
    }),
  )
})
