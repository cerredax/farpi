'use client'

import { useState } from 'react'
import { signOut } from '@/lib/supabase/client'
import { useT } from '@/lib/i18n/contexto'

/**
 * Cerrar sesión desde el menú: lo comparten `MoreMenu` (móvil) y `AccountFooter`
 * (escritorio), que antes tenían cada uno su copia y las dos se tragaban el error.
 *
 * Si sale bien, a la portada **recargando**: con la sesión cerrada, los datos de la
 * familia no pueden quedarse en la memoria de la pestaña. Si no, se dice que la
 * sesión **sigue abierta** —es lo que de verdad ha pasado— y el mismo botón sirve
 * para reintentar.
 */
export function useCerrarSesion() {
  const t = useT()
  const [saliendo, setSaliendo] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function cerrarSesion() {
    setSaliendo(true)
    setError(null)
    try {
      await signOut()
      // A la portada y no al login: quien sale de casa no está intentando entrar.
      // La regla de Next pide `router.push` para rutas internas, y aquí es justo lo
      // que no se quiere: recargar de verdad tira el estado que quedara en memoria.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = '/'
    } catch {
      setError(t.navegacion.noSeCerroSesion)
      setSaliendo(false)
    }
  }

  return { cerrarSesion, saliendo, error }
}
