/**
 * La Content Security Policy, en un solo sitio (27-12-2026).
 *
 * La que se aplica la pone `next.config.ts` en todas las respuestas, y el porqué
 * de cada directiva está allí. Aquí se arma, y se arma también **la siguiente**:
 * la misma política con los scripts por nonce en vez de `'unsafe-inline'`, que es
 * lo único que le falta para parar un XSS de script en línea.
 *
 * La estricta no se aplica. Se **ensaya**: con `CSP_ESTRICTA=ensayo`, el proxy
 * genera un nonce por petición y la manda como `Content-Security-Policy-Report-Only`,
 * que el navegador evalúa y no hace cumplir. Next lee el nonce de esa cabecera de
 * la petición (`get-script-nonce-from-header.js`) y se lo pone a sus scripts. Así
 * se ve qué rompería antes de que rompa nada; el procedimiento, en
 * `docs/produccion.md`.
 *
 * Los estilos no entran en el ensayo: Tailwind y React escriben atributos
 * `style`, que no admiten nonce, y quitar `'unsafe-inline'` ahí no compra casi nada.
 */

/**
 * El único destino externo además de Supabase.
 *
 * Los documentos se guardan en el Google Drive de quien los sube, y **la subida
 * va del navegador a Google directamente**, sin pasar por el servidor: una
 * función de Vercel corta el cuerpo de la petición muy por debajo de los 20 MB
 * que admite un documento. Leerlos sí pasa por Farpi —ahí el token es prestado— y
 * por eso no hace falta abrir nada más.
 *
 * Es el host de la API, no un comodín `*.google.com`: lo que se autoriza es
 * hablar con Drive, no con Google.
 */
export const GOOGLE_API = 'https://www.googleapis.com'

export interface OpcionesDeCsp {
  /** URL de Supabase, o `null` en modo demo (no se habla con nadie). */
  supabase: string | null
  /** El host de la API de Google Drive: la subida va del navegador a Google. */
  googleApi: string
  desarrollo: boolean
  /** Solo en la estricta: el nonce de esta petición. */
  nonce?: string
}

export function construirCsp({ supabase, googleApi, desarrollo, nonce }: OpcionesDeCsp): string {
  // Un origen de CSP no lleva la barra final.
  const base = supabase?.replace(/\/$/, '') ?? null
  const conexiones = base
    ? `'self' ${base} ${base.replace(/^https:/, 'wss:')} ${googleApi}`
    : "'self'"

  // `'unsafe-eval'` solo en desarrollo: lo necesita el refresco en caliente.
  const eval_ = desarrollo ? " 'unsafe-eval'" : ''
  const scripts = nonce
    // `strict-dynamic`: lo que carga un script con nonce hereda la confianza; los
    // `'self'` e `'unsafe-inline'` de detrás solo los leen navegadores viejos
    // que no entienden nonces, y ahí la política queda como la de hoy.
    ? `'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-inline'${eval_}`
    : `'self' 'unsafe-inline'${eval_}`

  return [
    "default-src 'self'",
    `script-src ${scripts}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${conexiones}`,
    "media-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')
}

/** Un nonce nuevo: 128 bits aleatorios en base64, como pide la guía de Next. */
export function nuevoNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...bytes))
}

/** Si el proxy tiene que mandar la política estricta en modo solo informe. */
export function ensayarCspEstricta(valor: string | undefined): boolean {
  return valor === 'ensayo'
}
