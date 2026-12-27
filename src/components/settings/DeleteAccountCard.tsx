'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Trash2 } from 'lucide-react'
import { signOut } from '@/lib/supabase/client'
import { pedirApi } from '@/lib/supabase-repos/api-farpi'
import { confirmacionDeBorradoValida, type VistaPreviaDelBorrado } from '@/lib/borrado-cuenta'
import { selectFamilySummary } from '@/lib/selectors'
import { useT } from '@/lib/i18n/contexto'

/**
 * Borrar cuenta, al final de la pestaña Cuenta y separada de `AccountActions`.
 *
 * Estuvo un tiempo en Legal para que no se confundiera con cerrar sesión, que
 * era la fila de justo encima. Desde que cerrar sesión vive en el menú de la
 * cuenta (28-08-2026) no hay con qué confundirla, y buscarla en Legal no se le
 * ocurre a nadie. Lo que se mantiene es la separación visual: tarjeta aparte, en
 * rojo y con confirmación, porque no es una acción más de una lista de ajustes.
 *
 * **Antes de borrar se enseña qué se borra** (27-12-2026), con los datos del
 * servidor y no con los del store, que solo tiene la familia activa: qué familia
 * se va entera y con qué dentro, de cuál sales y cuántos se quedan, cuál lo impide
 * y qué pasa con los archivos de tu Drive. Y la confirmación es **escribir el
 * correo de la cuenta**, que la ruta vuelve a comprobar: un doble toque se da sin
 * leer, el correo no. No es una segunda contraseña —quien tiene la sesión abierta
 * lo sabe— y no pretende serlo: lo que prueba es que se ha leído a qué cuenta
 * afecta, no quién es quien pulsa.
 */
type Estado = 'reposo' | 'cargando' | 'vista' | 'borrando'

export function DeleteAccountCard() {
  const router = useRouter()
  const t = useT()
  const b = t.ajustes.borrarCuenta
  const idCampo = useId()

  const [estado, setEstado] = useState<Estado>('reposo')
  const [vista, setVista] = useState<VistaPreviaDelBorrado | null>(null)
  const [escrito, setEscrito] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function revisar() {
    setEstado('cargando')
    setError(null)
    try {
      setVista(await pedirApi<VistaPreviaDelBorrado>('/api/account/delete', undefined, 'GET'))
      setEscrito('')
      setEstado('vista')
    } catch {
      setError(b.noSeCargo)
      setEstado('reposo')
    }
  }

  function cancelar() {
    setEstado('reposo')
    setVista(null)
    setEscrito('')
    setError(null)
  }

  async function borrar(e: React.FormEvent) {
    e.preventDefault()
    if (!vista) return
    if (!confirmacionDeBorradoValida(escrito, vista.cuenta)) {
      setError(b.noCoincide)
      return
    }
    setEstado('borrando')
    setError(null)
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmacion: escrito }),
      })
      // Sin sesión, el proxy contesta con la página de login y `fetch` la sigue: un
      // 200 que no es un borrado (ver `api-farpi.ts`).
      if (res.redirected) throw new Error(t.errores.sesion)
      if (!res.ok) {
        const cuerpo = await res.json().catch(() => ({})) as { codigo?: string }
        if (cuerpo.codigo === 'ultimo-admin') {
          // Algo cambió desde la vista previa: se vuelve a pedir para enseñarlo.
          await revisar()
          return
        }
        throw new Error(cuerpo.codigo === 'cuenta-pendiente' ? b.cuentaPendiente : b.noSeBorro)
      }
      // La cuenta ya no existe: no hay sesión que revocar en el servidor, solo la
      // de aquí que olvidar. Y si eso fallara, la cuenta está borrada igual.
      await signOut({ soloEsteDispositivo: true }).catch(() => {})
      router.replace('/auth/login')
    } catch (err) {
      setError(err instanceof Error ? err.message : b.noSeBorro)
      setEstado('vista')
    }
  }

  const abierta = (estado === 'vista' || estado === 'borrando') && vista

  return (
    <div className="rounded-2xl border border-danger-line bg-danger-tint px-4 py-4">
      <p className="text-sm font-black text-ink">{b.titulo}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">{b.explicacion}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">{b.noEsCerrarSesion}</p>

      {!abierta ? (
        <button
          type="button"
          onClick={revisar}
          disabled={estado === 'cargando'}
          className="mt-3 min-h-11 w-full rounded-xl border border-danger-line py-2.5 text-sm font-semibold text-danger-strong transition-colors hover:bg-danger-soft disabled:opacity-60"
        >
          {estado === 'cargando' ? (
            <span className="inline-flex items-center justify-center gap-2"><Loader2 size={15} className="animate-spin" /> {b.cargando}</span>
          ) : (
            <span className="inline-flex items-center justify-center gap-2"><Trash2 size={15} /> {b.boton}</span>
          )}
        </button>
      ) : (
        <form onSubmit={borrar} className="mt-3 space-y-3" data-vista-borrado-cuenta>
          <p className="text-sm text-ink">
            {b.seBorraLaCuenta}<strong translate="no" className="break-all">{vista.cuenta}</strong>.{' '}
            <strong>{b.noSePuedeDeshacer}</strong>
          </p>

          {vista.familias.length > 0 && (
            <ul className="space-y-2">
              {vista.familias.map(f => (
                <li key={f.id} data-accion={f.accion} className="rounded-xl border border-danger-line bg-white px-3 py-2 text-xs leading-relaxed">
                  <p className="font-bold text-ink" translate="no">{t.ajustes.familia.nombreEntreComillas(f.nombre)}</p>
                  <p className={f.accion === 'bloqueada' ? 'font-semibold text-danger-strong' : 'text-muted'}>
                    {f.accion === 'bloqueada'
                      ? b.familiaBloqueada
                      : f.accion === 'salir'
                        ? b.familiaSales(f.otrasPersonas)
                        : (() => {
                            const resumen = f.contenido && selectFamilySummary(f.contenido, t.ajustes.familia.resumen)
                            return resumen ? `${b.familiaSeBorra}${resumen}.` : b.familiaVacia
                          })()}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <p className="text-xs leading-relaxed text-muted">
            {vista.documentosEnTuDrive > 0 ? b.driveConDocumentos(vista.documentosEnTuDrive) : b.driveSinDocumentos}
          </p>

          {vista.bloqueada ? (
            <>
              <p className="text-xs font-semibold text-danger-strong" role="status">{b.bloqueada}</p>
              <button type="button" onClick={cancelar} className="min-h-11 w-full rounded-xl border border-line bg-white py-2.5 text-sm font-semibold text-ink">
                {b.cancelar}
              </button>
            </>
          ) : (
            <>
              <label htmlFor={idCampo} className="block text-xs font-semibold text-ink">{b.escribeLaCuenta}</label>
              <input
                id={idCampo}
                type="email"
                autoComplete="off"
                inputMode="email"
                value={escrito}
                onChange={e => { setEscrito(e.target.value); setError(null) }}
                required
                className="field-input"
              />
              <div className="flex flex-col gap-2 sm:flex-row-reverse">
                <button
                  type="submit"
                  disabled={estado === 'borrando'}
                  className="min-h-11 w-full rounded-xl bg-danger-strong px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {estado === 'borrando' ? (
                    <span className="inline-flex items-center justify-center gap-2"><Loader2 size={15} className="animate-spin" /> {b.borrando}</span>
                  ) : (
                    <span className="break-all">{b.confirmar(vista.cuenta)}</span>
                  )}
                </button>
                <button type="button" onClick={cancelar} disabled={estado === 'borrando'} className="min-h-11 w-full rounded-xl border border-line bg-white py-2.5 text-sm font-semibold text-ink">
                  {b.cancelar}
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {error && <p className="mt-2 text-xs font-medium text-danger-strong" role="alert">{error}</p>}
    </div>
  )
}
