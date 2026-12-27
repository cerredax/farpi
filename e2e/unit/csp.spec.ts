import { test, expect } from '@playwright/test'
import { construirCsp, ensayarCspEstricta, GOOGLE_API, nuevoNonce } from '@/lib/csp'

// La CSP de hoy y la que se ensaya, que salen de la misma función. Lo que se
// prueba es que la de hoy no ha cambiado al moverla y que la estricta solo cambia
// los scripts.

const directiva = (csp: string, nombre: string) =>
  csp.split('; ').find(d => d.startsWith(`${nombre} `))

test('la de hoy, con Supabase: scripts con unsafe-inline y conexiones solo a Supabase y Drive', () => {
  const csp = construirCsp({ supabase: 'https://abc.supabase.co/', googleApi: GOOGLE_API, desarrollo: false })
  expect(directiva(csp, 'script-src')).toBe("script-src 'self' 'unsafe-inline'")
  expect(directiva(csp, 'connect-src')).toBe(`connect-src 'self' https://abc.supabase.co wss://abc.supabase.co ${GOOGLE_API}`)
  for (const fija of ["object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"]) {
    expect(csp).toContain(fija)
  }
})

test('en modo demo no se habla con nadie, y eval solo en desarrollo', () => {
  expect(directiva(construirCsp({ supabase: null, googleApi: GOOGLE_API, desarrollo: false }), 'connect-src')).toBe("connect-src 'self'")
  expect(directiva(construirCsp({ supabase: null, googleApi: GOOGLE_API, desarrollo: true }), 'script-src')).toContain("'unsafe-eval'")
})

test('la estricta lleva el nonce y strict-dynamic, y no toca nada más', () => {
  const opciones = { supabase: 'https://abc.supabase.co', googleApi: GOOGLE_API, desarrollo: false }
  const hoy = construirCsp(opciones)
  const estricta = construirCsp({ ...opciones, nonce: 'abc123==' })
  expect(directiva(estricta, 'script-src')).toBe("script-src 'self' 'nonce-abc123==' 'strict-dynamic' 'unsafe-inline'")
  const sinScripts = (csp: string) => csp.split('; ').filter(d => !d.startsWith('script-src')).join('; ')
  expect(sinScripts(estricta)).toBe(sinScripts(hoy))
})

test('cada nonce es nuevo y tiene la forma que Next sabe leer', () => {
  const a = nuevoNonce()
  expect(a).not.toBe(nuevoNonce())
  expect(`'nonce-${a}'`).toMatch(/^'nonce-([A-Za-z0-9+/_-]+={0,2})'$/)
})

test('el ensayo solo se enciende con el valor exacto', () => {
  expect(ensayarCspEstricta('ensayo')).toBe(true)
  for (const otro of [undefined, '', '1', 'true', 'Ensayo']) expect(ensayarCspEstricta(otro)).toBe(false)
})
