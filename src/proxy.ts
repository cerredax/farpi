import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { construirCsp, ensayarCspEstricta, GOOGLE_API, nuevoNonce } from '@/lib/csp'
import { IS_DEMO_MODE, SUPABASE_URL } from '@/lib/supabase/env'

export async function proxy(request: NextRequest) {
  if (!ensayarCspEstricta(process.env.CSP_ESTRICTA)) return await updateSession(request)

  // El ensayo de la CSP estricta (ver `src/lib/csp.ts`). La cabecera va en la
  // petición para que Next lea el nonce y se lo ponga a sus scripts, y en la
  // respuesta para que el navegador la evalúe. Es `Report-Only`: no bloquea nada,
  // y la que manda sigue siendo la de `next.config.ts`.
  const politica = construirCsp({
    supabase: IS_DEMO_MODE ? null : SUPABASE_URL,
    googleApi: GOOGLE_API,
    desarrollo: process.env.NODE_ENV === 'development',
    nonce: nuevoNonce(),
  })
  request.headers.set('content-security-policy-report-only', politica)
  const respuesta = await updateSession(request)
  respuesta.headers.set('Content-Security-Policy-Report-Only', politica)
  return respuesta
}

export const config = {
  matcher: [
    // `sw.js` y `manifest.json` deben quedar fuera: son ficheros públicos de la
    // PWA y, si pasan por el control de sesión, se redirigen a /auth/login. El
    // navegador rechaza registrar un service worker que responde con redirect.
    //
    // `api/salud` también, y por una razón propia: es lo que mira el vigía
    // externo para saber si Supabase responde, así que no puede atravesar
    // justo la pieza que puede estar colgada. Pasando por el proxy esperaría
    // cinco segundos a la sesión antes de empezar a medir.
    //
    // `.well-known` tampoco (28-09-2026): ahí va `assetlinks.json`, que Android
    // descarga sin sesión para comprobar que la app de Google Play es de este
    // dominio. Redirigido al login, la app enseñaría la barra del navegador.
    '/((?!_next/static|_next/image|favicon.ico|icons|sw\\.js|manifest\\.json|robots\\.txt|sitemap\\.xml|api/salud|\\.well-known/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
