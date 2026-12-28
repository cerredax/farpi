'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { vueltaTrasEntrar } from '@/lib/validators'
import { sesionDeInvitacion, type SesionDeInvitacion } from '@/lib/peticiones'
import { Button } from '@/components/ui/Button'
import { useT } from '@/lib/i18n/contexto'
import { supabaseRepos } from '@/lib/supabase-repos'
import { TERMS_VERSION } from '@/lib/legal'
import { AceptarTerminos } from '@/components/legal/AceptarTerminos'
import { NuevaContrasena } from '@/components/auth/NuevaContrasena'

/**
 * Punto de aterrizaje de todos los enlaces de correo de Supabase.
 *
 * Tiene que ser una página de cliente, no un route handler: los enlaces de
 * invitación (`inviteUserByEmail`) devuelven la sesión en el **fragmento** de
 * la URL (`#access_token=…`), y el fragmento nunca llega al servidor. Cuando
 * esto se resolvía en el servidor, la invitación se perdía en silencio: el
 * usuario acababa autenticado pero sin entrar en la familia.
 *
 * Flujos que aterrizan aquí:
 *  - Invitación  → `#access_token=…&type=invite`  (implícito)
 *  - Alta, recuperación de contraseña y Google → `?code=…`  (PKCE)
 *  - Enlace caducado o ya usado → `#error=…&error_code=otp_expired`
 *
 * **La sesión del fragmento no se abre sola** (23-09-2026). Se abría en cuanto
 * llegaba, y unos tokens en una URL los puede escribir cualquiera: un enlace con
 * los de una cuenta ajena dejaba dentro de ella a quien lo abriera, sin que se
 * notara, y lo que subiera después acababa en la familia del que lo preparó. Ahora
 * solo se ofrece en un enlace de invitación y enseñando con qué correo se entra, y
 * hace falta pulsar «Entrar». El detalle, en `sesionDeInvitacion`.
 */
function CallbackHandler() {
  const router = useRouter()
  const params = useSearchParams()
  const t = useT().acceso.callback
  const [error, setError] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState<SesionDeInvitacion | null>(null)
  const [entrando, setEntrando] = useState(false)
  const [invitacionFallida, setInvitacionFallida] = useState<string | null>(null)
  const [pidiendoTerminos, setPidiendoTerminos] = useState(false)
  const [cuentaRecuperada, setCuentaRecuperada] = useState<string | null>(null)

  /** Lo que se hace ya con la sesión abierta: entrar en la familia y seguir. */
  async function terminar() {
    const supabase = createClient()
    // Flujo de invitación: dar de alta en la familia. La RPC es idempotente,
    // así que repetir el enlace no rompe nada.
    const inviteId = params.get('invite_id')
    if (inviteId) {
      // Antes de entrar en la familia, los Términos (28-12-2026): la RPC no acepta la invitación sin ellos, y aquí
      // se piden para que eso no salga como un error. Si la consulta falla, se sigue y decide la RPC.
      const aceptados = await supabaseRepos.legal.terminosAceptados(TERMS_VERSION).catch(() => true)
      if (!aceptados) {
        setPidiendoTerminos(true)
        return
      }
      const { error: rpcError } = await supabase.rpc('accept_family_invite', { p_invite_id: inviteId })
      // Ya aceptada es volver a abrir el mismo enlace: se está dentro y se sigue.
      if (rpcError && !rpcError.message.includes('ya fue aceptada')) {
        console.warn('[callback] No se pudo aceptar la invitación:', rpcError.message)
        // Se decía solo en la consola y se seguía a Inicio (hasta el 28-09-2026):
        // quien venía a entrar en una familia aparecía en una app vacía sin saber
        // por qué. El texto es nuestro, como el de los enlaces rotos.
        setInvitacionFallida(
          rpcError.message.includes('caducado')
            ? t.invitacionCaducada
            : rpcError.message.includes('cancelada')
              ? t.invitacionCancelada
              : t.invitacionFallida,
        )
        return
      }
    }
    // `next` viene en la URL del correo: solo se acepta si es una ruta de la
    // propia app. Ver `vueltaTrasEntrar`.
    router.replace(vueltaTrasEntrar(params.get('next')))
    router.refresh()
  }

  async function entrar() {
    if (!pendiente) return
    setEntrando(true)
    const { data } = await createClient().auth.setSession({
      access_token: pendiente.accessToken,
      refresh_token: pendiente.refreshToken,
    })
    if (!data.session) {
      setPendiente(null)
      setError(t.sesionFallida)
      return
    }
    await terminar()
  }

  useEffect(() => {
    let cancelado = false

    async function procesar() {
      const hash = new URLSearchParams(
        typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '') : '',
      )

      // Supabase informa de los enlaces caducados o ya usados por el fragmento.
      const errorCode = hash.get('error_code') ?? hash.get('error')
      if (errorCode) {
        if (cancelado) return
        // El texto es siempre nuestro, nunca el `error_description` de la URL
        // (23-09-2026): lo que va en un enlace lo escribe quien lo manda, y esta
        // pantalla lo enseñaba con la cara de Farpi — «Tu cuenta está bloqueada,
        // llama al…». El motivo de verdad va a la consola, que es donde sirve.
        if (errorCode !== 'otp_expired') {
          console.warn('[callback] enlace con error:', errorCode, hash.get('error_description'))
        }
        setError(
          errorCode === 'otp_expired'
            ? t.enlaceCaducado
            : t.enlaceInvalido,
        )
        return
      }

      const supabase = createClient()

      // El cliente canjea el código PKCE al arrancar. Solo el aviso de recuperación
      // de Supabase permite cambiar la contraseña. Una sesión anterior puede seguir
      // abierta aunque el enlace haya caducado o se haya abierto en otro navegador.
      const recuperacion: { usuario?: string } = {}
      const { data: { subscription } } = supabase.auth.onAuthStateChange((evento, sesion) => {
        if (evento === 'PASSWORD_RECOVERY' && sesion) recuperacion.usuario = sesion.user.id
      })
      const { data: { session } } = await supabase.auth.getSession().finally(() => subscription.unsubscribe())
      if (cancelado) return
      if (recuperacion.usuario && session?.user.id === recuperacion.usuario) {
        setCuentaRecuperada(recuperacion.usuario)
        return
      }
      if (params.get('recuperar') === '1') {
        setError(t.enlaceInvalido)
        return
      }
      if (session) {
        await terminar()
        return
      }

      const invitacion = sesionDeInvitacion(window.location.hash, params.get('invite_id'))
      if (invitacion) {
        setPendiente(invitacion)
        return
      }

      // Con `?code=` (PKCE) el fallo es casi siempre abrir el enlace en otro navegador
      // o dispositivo que el del registro: la cuenta ya está confirmada y falta solo entrar.
      setError(params.get('code') ? t.sesionFallidaOtroNavegador : t.sesionFallida)
    }

    void procesar()
    return () => { cancelado = true }
    // `terminar` se lee de este mismo render y solo depende de `params` y
    // `router`, que ya están aquí.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, router])

  if (cuentaRecuperada) {
    return <NuevaContrasena usuario={cuentaRecuperada} onContinuar={() => void terminar()} />
  }

  if (pidiendoTerminos) {
    return <AceptarTerminos invitacion onAceptado={() => { setPidiendoTerminos(false); void terminar() }} />
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-6 text-center">
      <div className="max-w-sm">
        {invitacionFallida ? (
          <>
            <p className="text-lg font-extrabold text-ink">{t.noHasEntrado}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">{invitacionFallida}</p>
            <Button
              size="lg"
              fullWidth
              className="mt-5"
              onClick={() => {
                router.replace(vueltaTrasEntrar(params.get('next')))
                router.refresh()
              }}
            >
              {t.seguirAFarpi}
            </Button>
          </>
        ) : error ? (
          <>
            <p className="text-lg font-extrabold text-ink">{t.noHemosPodidoAbrir}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">{error}</p>
            <a
              href="/auth/login"
              className="mt-5 inline-block rounded-2xl bg-primary-strong px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-primary-deep"
            >
              {t.irAIniciarSesion}
            </a>
          </>
        ) : pendiente ? (
          <>
            <p className="text-lg font-extrabold text-ink">{t.vasAEntrarComo}</p>
            <p className="mt-2 break-all text-base font-bold text-ink">{pendiente.correo}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {t.siNoEsTuCorreo}
            </p>
            <Button size="lg" fullWidth className="mt-5" onClick={() => void entrar()} disabled={entrando}>
              {entrando ? t.entrando : t.entrar}
            </Button>
            <a
              href="/auth/login"
              className="mt-2 inline-flex min-h-11 items-center justify-center px-4 text-sm font-bold text-primary-strong"
            >
              {t.noSoyYo}
            </a>
          </>
        ) : (
          <>
            <p className="text-lg font-extrabold text-ink">{t.entrandoEnFarpi}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t.validandoEnlace}</p>
          </>
        )}
      </div>
    </div>
  )
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={null}>
      <CallbackHandler />
    </Suspense>
  )
}
