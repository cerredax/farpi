'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { useT } from '@/lib/i18n/contexto'
import { createClient } from '@/lib/supabase/client'

/** El enlace ya ha abierto una sesión. Comprobamos la cuenta de nuevo al guardar
 * porque otra pestaña puede haber cambiado la sesión mientras se escribía. */
export function NuevaContrasena({ usuario, onContinuar }: { usuario: string; onContinuar: () => void }) {
  const { acceso, ajustes } = useT()
  const t = acceso.callback
  const c = ajustes.contrasena
  const [contrasena, setContrasena] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [guardada, setGuardada] = useState(false)

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    if (contrasena.length < 8) {
      setError(acceso.tarjeta.errores.contrasenaCorta)
      return
    }
    if (contrasena !== confirmacion) {
      setError(acceso.tarjeta.contrasenasNoCoinciden)
      return
    }
    setError(null)
    setGuardando(true)
    try {
      const { auth } = createClient()
      const { data } = await auth.getSession()
      if (data.session?.user.id !== usuario) {
        setError(t.sesionCambiada)
        return
      }
      const resultado = await auth.updateUser({ password: contrasena })
      if (resultado.error) {
        setError(t.noSeGuardoContrasena)
        return
      }
      setContrasena('')
      setConfirmacion('')
      setGuardada(true)
    } catch {
      setError(t.noSeGuardoContrasena)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-8">
      <div className="space-y-5 rounded-3xl border border-line bg-white p-5 shadow-sm">
        <h1 className="text-xl font-extrabold text-ink" role={guardada ? 'status' : undefined}>
          {guardada ? c.actualizada : c.nueva}
        </h1>
        {guardada ? (
          <Button size="lg" fullWidth onClick={onContinuar}>{t.seguirAFarpi}</Button>
        ) : (
          <form onSubmit={guardar} className="space-y-4">
            <Field label={c.nueva} htmlFor="nueva-contrasena">
              <input
                id="nueva-contrasena"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                placeholder={acceso.tarjeta.contrasenaPlaceholder}
                className="field-input"
                value={contrasena}
                onChange={e => { setContrasena(e.target.value); setError(null) }}
              />
            </Field>
            <Field label={acceso.tarjeta.repiteContrasena} htmlFor="confirmar-contrasena">
              <input
                id="confirmar-contrasena"
                type="password"
                autoComplete="new-password"
                required
                className="field-input"
                value={confirmacion}
                onChange={e => { setConfirmacion(e.target.value); setError(null) }}
              />
            </Field>
            {error && <p role="alert" className="text-sm font-semibold text-danger-strong">{error}</p>}
            <Button type="submit" size="lg" fullWidth disabled={guardando}>
              {guardando ? c.guardando : t.guardarContrasena}
            </Button>
          </form>
        )}
      </div>
    </main>
  )
}
