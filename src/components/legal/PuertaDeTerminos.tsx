'use client'

import { useEffect, useState } from 'react'
import { TERMS_VERSION } from '@/lib/legal'
import { IS_DEMO_MODE } from '@/lib/supabase/env'
import { mockRepos } from '@/lib/mock-repos'
import { supabaseRepos } from '@/lib/supabase-repos'
import { CargandoFarpi } from '@/components/layout/CargandoFarpi'
import { AceptarTerminos } from './AceptarTerminos'

/**
 * Lo que hay detrás solo se enseña a quien ha aceptado la versión vigente de los Términos (28-12-2026). Envuelve la
 * app (`(app)/layout.tsx`) y el onboarding, que son las dos puertas por las que una cuenta entra a usar Farpi.
 *
 * **Si la consulta falla, se deja pasar.** No es descuido: la que manda es la base, que no deja crear una familia ni
 * aceptar una invitación sin la aceptación registrada (`create_family_with_admin`, `accept_family_invite`). Aquí se
 * trata de pedirla a tiempo, no de ser la cerradura; y una red que se corta un momento no puede dejar a una familia
 * fuera de su propia casa. Lo mismo en el rato entre desplegar la app y aplicar la tabla.
 */
export function PuertaDeTerminos({ children }: { children: React.ReactNode }) {
  const [estado, setEstado] = useState<'mirando' | 'falta' | 'dentro'>('mirando')

  useEffect(() => {
    let cancelado = false
    ;(IS_DEMO_MODE ? mockRepos : supabaseRepos).legal.terminosAceptados(TERMS_VERSION)
      .then(aceptados => { if (!cancelado) setEstado(aceptados ? 'dentro' : 'falta') })
      .catch(() => { if (!cancelado) setEstado('dentro') })
    return () => { cancelado = true }
  }, [])

  if (estado === 'mirando') return <CargandoFarpi />
  if (estado === 'falta') return <AceptarTerminos onAceptado={() => setEstado('dentro')} />
  return <>{children}</>
}
