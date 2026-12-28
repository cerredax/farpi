'use client'

import { useState } from 'react'
import Link from 'next/link'
import { FileText, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Casilla } from '@/components/ui/Casilla'
import { useCerrarSesion } from '@/hooks/useCerrarSesion'
import { EDAD_MINIMA, TERMS_FECHA, TERMS_VERSION } from '@/lib/legal'
import { IS_DEMO_MODE } from '@/lib/supabase/env'
import { mockRepos } from '@/lib/mock-repos'
import { supabaseRepos } from '@/lib/supabase-repos'
import { useT } from '@/lib/i18n/contexto'

/**
 * La pantalla que pide aceptar los Términos de servicio (28-12-2026) a quien todavía no lo ha hecho con la versión
 * vigente: quien entra con Google o por una invitación —que no pasan por el formulario del alta—, las cuentas de
 * antes de que existiera el registro y todas cuando la versión cambie.
 *
 * El acto de aceptar es el botón, con la casilla de la edad marcada: nada sale marcado de serie. Los enlaces se
 * abren en otra pestaña para que leerlos no tire lo que hay aquí. Quien no quiere aceptar tiene las dos salidas a la
 * vista —cerrar sesión y borrar la cuenta—, porque una puerta sin salida no es un consentimiento.
 *
 * `invitacion` cambia el título y añade lo que el recién llegado va a ver, **sin nombrar la familia**: esta pantalla
 * sale antes de aceptar la invitación, y hasta entonces quien mira no es de ella.
 */
export function AceptarTerminos({ onAceptado, invitacion = false }: { onAceptado: () => void; invitacion?: boolean }) {
  const t = useT().acceso.terminos
  const { cerrarSesion, saliendo, error: errorAlSalir } = useCerrarSesion()
  const [edad, setEdad] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function aceptar(e: React.FormEvent) {
    e.preventDefault()
    if (!edad) {
      setError(t.faltaEdad(EDAD_MINIMA))
      return
    }
    setGuardando(true)
    setError(null)
    try {
      await (IS_DEMO_MODE ? mockRepos : supabaseRepos).legal.aceptarTerminos(TERMS_VERSION)
      onAceptado()
    } catch {
      setError(t.noSeGuardo)
      setGuardando(false)
    }
  }

  const enlace = 'inline-flex min-h-11 items-center font-semibold text-primary-strong underline underline-offset-2'

  return (
    <div className="min-h-dvh bg-canvas px-5 py-10">
      <div className="mx-auto flex min-h-[calc(100dvh-5rem)] max-w-md flex-col justify-center">
        <div className="mb-6 text-center">
          <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-[1.2rem] bg-primary-deepest text-white shadow-sm">
            <FileText size={25} strokeWidth={2.4} />
          </div>
          <h1 className="text-2xl font-extrabold text-ink">{invitacion ? t.tituloInvitacion : t.titulo}</h1>
        </div>

        <form onSubmit={aceptar} noValidate className="space-y-4 rounded-[1.75rem] border border-line bg-white p-6 shadow-sm">
          <p className="text-sm leading-relaxed text-ink">{t.queEs}</p>
          <p className="text-sm leading-relaxed text-ink">{invitacion ? t.invitacion : t.quienVe}</p>
          <p className="text-sm leading-relaxed text-muted">{t.condiciones(TERMS_FECHA, EDAD_MINIMA)}</p>

          <ul className="flex flex-wrap gap-x-4 text-sm">
            <li><Link href="/terminos" target="_blank" rel="noopener" className={enlace}>{t.terminos}</Link></li>
            <li><Link href="/privacidad" target="_blank" rel="noopener" className={enlace}>{t.privacidad}</Link></li>
          </ul>

          {/* El borde va fuera de la casilla: dentro le quitaría 2 px a los 44 del control. */}
          <div className="rounded-2xl border border-line bg-canvas px-3">
            <Casilla checked={edad} onChange={marcada => { setEdad(marcada); setError(null) }}>
              {t.confirmoEdad(EDAD_MINIMA)}
            </Casilla>
          </div>

          {error && (
            <p role="alert" className="rounded-2xl border border-danger-line bg-danger-soft px-4 py-3 text-sm font-medium text-danger-strong">
              {error}
            </p>
          )}

          <Button type="submit" fullWidth size="lg" disabled={guardando}>
            {guardando ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 size={15} className="animate-spin" />
                {t.aceptando}
              </span>
            ) : t.aceptar}
          </Button>
        </form>

        <div className="mt-5 space-y-1 text-center text-sm text-muted">
          <p>{t.siNoQuieres}</p>
          <div className="flex flex-wrap items-center justify-center gap-x-4">
            <Button type="button" variant="ghost" size="sm" onClick={() => void cerrarSesion()} disabled={saliendo}>
              {t.cerrarSesion}
            </Button>
            <Link href="/borrar-cuenta" target="_blank" rel="noopener" className={enlace}>{t.borrarCuenta}</Link>
          </div>
          {errorAlSalir && <p role="alert" className="text-danger-strong">{errorAlSalir}</p>}
        </div>
      </div>
    </div>
  )
}
