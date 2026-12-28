'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, User } from 'lucide-react'
import { createClient, IS_DEMO_MODE } from '@/lib/supabase/client'
import { isAuthProviderEnabled } from '@/lib/supabase/auth-providers'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Garantias } from '@/components/ui/Garantias'
import { useT } from '@/lib/i18n/contexto'
import type { Diccionario } from '@/lib/i18n'
import { vueltaTrasEntrar } from '@/lib/validators'
import { EDAD_MINIMA, TERMS_VERSION } from '@/lib/legal'

export type AuthMode = 'signin' | 'signup'

/**
 * Entrar y crear cuenta: las dos pestañas, Google si está activo, los campos y
 * recuperar contraseña.
 *
 * Vivía dentro de `LoginForm` hasta el 01-09-2026, mezclado con la maqueta de
 * la pantalla de login. Salió de ahí cuando la **portada pública** pasó a
 * enseñar el formulario de verdad en vez de un botón que llevaba a él: quien
 * llega a Farpi puede entrar sin cambiar de página. Copiarlo habría sido peor
 * que moverlo —dos formularios de autenticación divergen en cuanto alguien
 * toca un mensaje de error—, así que hay uno solo y lo montan los dos sitios:
 * `/auth/login` (donde aterrizan las invitaciones y los correos de
 * recuperación) y `LandingPage`.
 *
 * No trae ancho ni márgenes propios a propósito: lo pone quien lo coloca. En el
 * login es una columna de 420 px y en la portada va debajo del ejemplo.
 *
 * `conGarantias={false}` quita las tres palabras de debajo. Las pide la
 * portada, que ya las enseña en la presentación.
 */

const PASSWORD_MIN_LENGTH = 8

/**
 * La pantalla que se pedía antes de entrar: el proxy la deja en `?next=` al
 * mandar al login (`loginConVuelta`). Se lee al enviar y no con
 * `useSearchParams`, que obligaría a envolver en `Suspense` la portada, que es
 * estática. Sin `next`, como en la portada, Inicio.
 */
function vuelta(): string {
  return vueltaTrasEntrar(new URLSearchParams(location.search).get('next'))
}

/** Lo mismo para lo que pasa por un correo o por Google y vuelve por `/auth/callback`. */
function urlDeVuelta(): string {
  return `${location.origin}/auth/callback?next=${encodeURIComponent(vuelta())}`
}

function authErrorMessage(message: string, t: Diccionario['acceso']['tarjeta']['errores']) {
  const normalized = message.toLowerCase()
  if (normalized.includes('invalid login credentials')) return t.credenciales
  if (normalized.includes('email not confirmed')) return t.sinConfirmar
  if (normalized.includes('password')) return t.contrasenaCorta
  if (normalized.includes('already registered') || normalized.includes('already exists')) return t.yaRegistrado
  return message
}

export function AuthCard({
  modoInicial,
  conGarantias = true,
  tituloPrincipal = false,
  subtituloRegistro,
}: {
  modoInicial: AuthMode
  conGarantias?: boolean
  tituloPrincipal?: boolean
  subtituloRegistro?: string
}) {
  const router = useRouter()
  const todo = useT().acceso
  const t = todo.tarjeta
  const tl = todo.terminos

  const [authMode, setAuthMode] = useState<AuthMode>(modoInicial)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [mayorDeEdad, setMayorDeEdad] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [recuperando, setRecuperando] = useState(false)
  const [enlaceEnviado, setEnlaceEnviado] = useState(false)
  const correo = useRef<HTMLInputElement>(null)
  const [correoPendiente, setCorreoPendiente] = useState<string | null>(null)
  const [googleEnabled, setGoogleEnabled] = useState(false)
  const confirmacion = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (correoPendiente || enlaceEnviado) confirmacion.current?.focus()
    else if (recuperando) correo.current?.focus()
  }, [correoPendiente, enlaceEnviado, recuperando])

  // El botón de Google solo aparece si el proveedor está habilitado en Supabase.
  useEffect(() => {
    let active = true
    isAuthProviderEnabled('google').then(enabled => { if (active) setGoogleEnabled(enabled) })
    return () => { active = false }
  }, [])

  const isSignup = authMode === 'signup'
  const Titulo = tituloPrincipal ? 'h1' : 'h2'
  const passwordIsValid = password.length >= PASSWORD_MIN_LENGTH
  const passwordsMatch = !isSignup || password === confirmPassword

  /**
   * Qué falta, dicho, o `null` si no falta nada.
   *
   * El botón de enviar no se apaga porque falte un campo (28-09-2026): estuvo
   * `disabled` hasta que el formulario era válido, y apagado sin explicación no
   * dice qué falta. Ahora se pulsa siempre, y hablan primero `required` y
   * `minLength` del navegador. Esto es para lo que ellos no ven: un nombre de
   * solo espacios, dos contraseñas distintas, o un valor que ha puesto un gestor
   * de contraseñas por código, que el navegador no mide.
   */
  function motivoInvalido(): string | null {
    if (!email.trim()) return t.escribeTuCorreo
    if (!passwordIsValid) return t.errores.contrasenaCorta
    if (isSignup && !fullName.trim()) return t.escribeTuNombre
    if (!passwordsMatch) return t.contrasenasNoCoinciden
    if (isSignup && !mayorDeEdad) return tl.faltaEdad(EDAD_MINIMA)
    return null
  }

  function switchMode(mode: AuthMode) {
    setAuthMode(mode)
    setError(null)
    setCorreoPendiente(null)
    setRecuperando(false)
    setEnlaceEnviado(false)
    setShowPassword(false)
    setPassword('')
    setConfirmPassword('')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const motivo = motivoInvalido()
    if (motivo) { setError(motivo); return }

    const supabase = createClient()
    const cleanEmail = email.trim().toLowerCase()

    setLoading(true)
    setError(null)

    if (isSignup) {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: urlDeVuelta(),
          // `terms_version` es la prueba de la aceptación (28-12-2026): el trigger `record_signup_terms` la apunta
          // en `terms_acceptances` con la hora del servidor al crearse la cuenta. El acto es pulsar «Crear cuenta»
          // con el aviso de debajo a la vista y la casilla de la edad marcada.
          data: { full_name: fullName.trim(), terms_version: TERMS_VERSION },
        },
      })

      setLoading(false)

      if (signUpError) { setError(authErrorMessage(signUpError.message, t.errores)); return }
      if (data.session) { router.replace(vuelta()); router.refresh(); return }

      setCorreoPendiente(cleanEmail)
      setPassword('')
      setConfirmPassword('')
      setShowPassword(false)
      return
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({ email: cleanEmail, password })
    setLoading(false)

    if (signInError) { setError(authErrorMessage(signInError.message, t.errores)); return }
    router.replace(vuelta())
    router.refresh()
  }

  async function enviarEnlace(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${urlDeVuelta()}&recuperar=1`,
      })
      if (error) setError(t.noSeEnvio)
      else setEnlaceEnviado(true)
    } catch {
      setError(t.noSeEnvio)
    } finally {
      setLoading(false)
    }
  }

  async function handleGoogle() {
    setError(null)
    const supabase = createClient()
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: urlDeVuelta() },
    })
    if (oauthError) setError(authErrorMessage(oauthError.message, t.errores))
  }

  return (
    <div>
      <div className="mb-6">
        <Titulo className="text-2xl font-black tracking-tight text-ink">
          {recuperando ? t.recuperarContrasena : isSignup ? t.tituloRegistro : t.tituloEntrar}
        </Titulo>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          {recuperando ? t.ayudaRecuperacion : isSignup ? (subtituloRegistro ?? t.subtituloRegistro) : t.subtituloEntrar}
        </p>
      </div>

      {IS_DEMO_MODE ? (
        <div className="rounded-[1.5rem] border border-line bg-white p-5 shadow-sm">
          <div className="flex items-start gap-3 rounded-2xl bg-warm px-4 py-4">
            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-white text-primary shadow-sm">
              <CheckCircle2 size={18} strokeWidth={2.4} />
            </span>
            <div>
              <p className="text-sm font-black text-ink">{t.modoLocal}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                {t.modoLocalExplicacion}
              </p>
            </div>
          </div>
        </div>
      ) : recuperando ? (
        <div className="space-y-4 rounded-[1.5rem] border border-line bg-white p-5 shadow-sm">
          {enlaceEnviado ? (
            <div ref={confirmacion} tabIndex={-1} role="status" className="rounded-2xl bg-primary-tint p-4 text-sm text-ink">
              <p className="font-extrabold">{t.revisaTuCorreo}</p>
              <p className="mt-2 wrap-anywhere">{t.enlaceDeRecuperacion(email.trim().toLowerCase())}</p>
            </div>
          ) : (
            <form onSubmit={enviarEnlace} className="space-y-4">
              <Field label={t.correo} htmlFor="correo-recuperacion">
                <InputIcon icon={<Mail size={15} />}>
                  <input
                    ref={correo}
                    id="correo-recuperacion"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder={t.correoPlaceholder}
                    className="form-input"
                  />
                </InputIcon>
              </Field>
              {error && <Alert>{error}</Alert>}
              <Button type="submit" fullWidth size="lg" disabled={loading}>
                {loading ? t.unMomento : t.enviarEnlace}
              </Button>
            </form>
          )}
          <Button type="button" variant="ghost" size="sm" fullWidth disabled={loading} onClick={() => switchMode('signin')}>
            {t.volverAEntrar}
          </Button>
        </div>
      ) : (
        <div className="rounded-[1.5rem] border border-line bg-white p-5 shadow-[0_12px_45px_rgba(37,37,37,0.08)]">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1">
            {(['signin', 'signup'] as const).map(mode => (
              <button
                key={mode}
                type="button"
                onClick={() => switchMode(mode)}
                disabled={loading}
                aria-pressed={authMode === mode}
                /* `min-h-11`: medían 40 px de alto, y la suite no lo veía porque
                   en modo demo este formulario no se pinta. */
                className={`min-h-11 rounded-xl py-2.5 text-sm font-bold transition-all ${
                  authMode === mode
                    ? 'bg-white text-ink shadow-sm'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {mode === 'signin' ? t.pestanaEntrar : t.pestanaRegistro}
              </button>
            ))}
          </div>

          {correoPendiente && (
            <div ref={confirmacion} tabIndex={-1} role="status" className="rounded-2xl border border-primary-line bg-primary-tint p-4 text-ink">
              <p className="flex items-center gap-2 text-base font-extrabold">
                <Mail size={18} aria-hidden />{t.revisaTuCorreo}
              </p>
              <p className="mt-2 wrap-anywhere text-sm leading-relaxed">{t.enlaceDeConfirmacion(correoPendiente)}</p>
            </div>
          )}

          {googleEnabled && !correoPendiente && (
            <>
              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading}
                /* **El único sitio de la app con azul, y con el de Google.** El
                   resto de la interfaz es crema y verde salvia, así que al pasar
                   por encima y al pulsar este botón se va a la paleta de Google:
                   `blue-50` (#E8F0FE) con el borde en `blue-500` (#4285F4) para el
                   ratón encima, y `blue-100` (#D2E3FC) mientras está pulsado. Son
                   los tonos oficiales de su botón de acceso, los mismos cuatro
                   colores que ya lleva el logo de al lado.

                   Los números van a pelo y no como token de `globals.css` a
                   propósito: no son colores de Farpi, son de Google, y un token
                   invitaría a usarlos en otro sitio.

                   Antes tenía solo `hover:bg-surface` y no parecía que se pulsara.
                   En un móvil el hover se queda pegado después del toque, así que
                   el botón se quedaba de otro color sin haberse hundido, y encima
                   el crema de `surface` está a un paso del blanco (#F0EDE8 sobre
                   #FFF). El hundido al 97 % es el de `Button`, que es lo que hace
                   que se lea como una pulsación y no como un cambio de estado. */
                className="mb-4 flex w-full select-none touch-manipulation items-center justify-center gap-2.5 rounded-2xl border border-line bg-white py-3 text-sm font-bold text-ink transition-[background-color,border-color,transform] duration-150 hover:border-[#4285F4] hover:bg-[#E8F0FE] active:scale-[0.97] active:border-[#1A73E8] active:bg-[#D2E3FC] active:duration-0"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.15-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
                  <path fill="#FBBC05" d="M5.85 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.67-2.84Z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.67 2.84C6.71 7.3 9.14 5.38 12 5.38Z" />
                </svg>
                {t.continuarConGoogle}
              </button>

              <AvisoLegal google />
              <div className="mb-4 flex items-center gap-3">
                <div className="h-px flex-1 bg-line" />
                <span className="text-[11px] font-semibold uppercase tracking-widest text-muted">{t.o}</span>
                <div className="h-px flex-1 bg-line" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} hidden={!!correoPendiente} className="space-y-4">
            {isSignup && (
              <Field label={t.tuNombre} htmlFor="full-name">
                <InputIcon icon={<User size={15} />}>
                  <input
                    id="full-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder={t.tuNombrePlaceholder}
                    className="form-input"
                  />
                </InputIcon>
              </Field>
            )}

            <Field label={t.correo} htmlFor="email">
              <InputIcon icon={<Mail size={15} />}>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder={t.correoPlaceholder}
                  className="form-input"
                />
              </InputIcon>
            </Field>

            <Field label={t.contrasena} htmlFor="password">
              <InputIcon
                icon={<Lock size={15} />}
                after={
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    /* 44×44 y el icono en medio. Era el icono a pelo, 15×15, por
                       debajo incluso de los 24 de la WCAG. Cabe entero: el campo
                       mide 49 de alto y deja 44 a la derecha (`pr-11`). */
                    className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-muted transition-colors hover:text-ink"
                    aria-label={showPassword ? t.ocultarContrasena : t.mostrarContrasena}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                }
              >
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  minLength={PASSWORD_MIN_LENGTH}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder={t.contrasenaPlaceholder}
                  className="form-input pr-11"
                />
              </InputIcon>
              {password && !passwordIsValid && (
                <p className="mt-1 text-[11px] font-semibold text-danger-strong">{t.minimoOchoCaracteres}</p>
              )}
            </Field>

            {isSignup && (
              <Field label={t.repiteContrasena} htmlFor="confirm-password">
                <InputIcon icon={<Lock size={15} />}>
                  <input
                    id="confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder={t.repiteContrasenaPlaceholder}
                    className="form-input"
                  />
                </InputIcon>
                {confirmPassword && !passwordsMatch && (
                  <p className="mt-1 text-[11px] font-semibold text-danger-strong">{t.contrasenasNoCoinciden}</p>
                )}
              </Field>
            )}

            {isSignup && (
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={mayorDeEdad}
                  onChange={e => setMayorDeEdad(e.target.checked)}
                  className="h-11 w-11 flex-shrink-0 accent-[var(--color-primary-strong)]"
                />
                {tl.confirmoEdad(EDAD_MINIMA)}
              </label>
            )}

            {/* El aviso va **antes de pulsar** y pegado al botón: los enlaces se abren en otra pestaña para no
                perder lo escrito. */}
            {isSignup && (
              <AvisoLegal />
            )}

            {error && <Alert>{error}</Alert>}

            <Button type="submit" fullWidth size="lg" disabled={loading}>
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 size={15} className="animate-spin" />
                  {t.unMomento}
                </span>
              ) : isSignup ? (
                t.crearCuenta
              ) : (
                t.entrar
              )}
            </Button>

            {!isSignup && (
              <button
                type="button"
                onClick={() => {
                  switchMode('signin')
                  setRecuperando(true)
                }}
                disabled={loading}
                /* `min-h-11`: medía 20 px de alto, un renglón de letra pequeña. */
                className="flex min-h-11 w-full items-center justify-center text-xs font-semibold text-primary-strong hover:underline disabled:opacity-40"
              >
                {t.recuperarContrasena}
              </button>
            )}
          </form>
        </div>
      )}

      {/* Debajo del formulario, que es donde se duda: quien está a punto de
          escribir su correo quiere saber quién lo va a ver y si esto cuesta. */}
      {conGarantias && !recuperando && <Garantias className="mt-5 justify-center lg:hidden" />}

      <style jsx>{`
        .form-input {
          width: 100%;
          border-radius: 0.875rem;
          border: 1.5px solid var(--color-line);
          background: var(--color-canvas);
          padding: 0.8rem 1rem 0.8rem 2.6rem;
          font-size: 0.875rem;
          font-weight: 500;
          color: var(--color-ink);
          outline: none;
          transition: border-color 150ms, box-shadow 150ms, background 150ms;
        }
        .form-input::placeholder { color: var(--color-faint); }
        .form-input:focus {
          border-color: var(--color-primary);
          background: #fffdf9;
          box-shadow: 0 0 0 3px rgba(139,168,136,0.18);
        }
      `}</style>
    </div>
  )
}

function InputIcon({
  icon,
  after,
  children,
}: {
  icon: React.ReactNode
  after?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">
        {icon}
      </span>
      {children}
      {after}
    </div>
  )
}

function AvisoLegal({ google = false }: { google?: boolean }) {
  const t = useT().acceso.terminos
  const enlace = 'inline-flex min-h-11 items-center font-semibold text-primary-strong underline underline-offset-2'

  return (
    <p className="text-sm leading-relaxed text-muted">
      {google ? t.google : t.altaAntes}
      <Link href="/terminos" target="_blank" rel="noopener" className={enlace}>{t.terminos}</Link>
      {t.altaEntre}
      <Link href="/privacidad" target="_blank" rel="noopener" className={enlace}>{t.privacidad}</Link>
      {t.altaDespues}
    </p>
  )
}

function Alert({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="rounded-2xl border border-danger-line bg-danger-soft px-4 py-3 text-sm font-medium text-danger-strong">
      {children}
    </div>
  )
}
