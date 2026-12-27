'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { StoreProvider } from '@/lib/store-context'
import { readActiveFamilyId, writeActiveFamilyId } from '@/lib/family-config'
import { createClient, IS_DEMO_MODE } from '@/lib/supabase/client'
import { escucharOtrasPestanas } from '@/lib/sesion-local'
import { supabaseRepos } from '@/lib/supabase-repos'
import { sincronizarPush } from '@/lib/push'
import { TopBar } from './TopBar'
import { BottomNav } from './BottomNav'
import { SideNav } from './SideNav'
import { SaveStatus } from './SaveStatus'
import { CargandoFarpi, ErrorDeArranque } from './CargandoFarpi'
import { useT } from '@/lib/i18n/contexto'
import type { Family } from '@/types'

export function AppShell({ children }: { children: React.ReactNode }) {
  const [familyId, setFamilyId] = useState<string>(() => readActiveFamilyId())
  const [familiasIniciales, setFamiliasIniciales] = useState<Family[]>()
  const [isResolvingFamily, setIsResolvingFamily] = useState(!IS_DEMO_MODE)
  const [resolveError, setResolveError] = useState<string | null>(null)
  const router = useRouter()
  const t = useT()

  // Que este dispositivo siga recibiendo los avisos sin tener que volver a
  // activarlos (28-09-2026). No hace nada en modo demo ni sin permiso concedido;
  // el porqué entero, en `sincronizarPush`.
  useEffect(() => {
    void sincronizarPush()
  }, [])

  // Otra pestaña ha cerrado la sesión, o al volver a esta la cuenta ya no es la
  // misma (27-12-2026). En los dos casos lo que hay en memoria es de alguien que ya
  // no está, y se tira recargando: a la portada si no hay sesión, a Inicio si ha
  // entrado otra cuenta —un enlace de invitación abierto en otra pestaña, por
  // ejemplo—. El aviso llega por `BroadcastChannel` (`sesion-local.ts`); la
  // comprobación al volver cubre los navegadores sin él y los cambios de cuenta,
  // que no pasan por ningún botón de esta app.
  useEffect(() => {
    const dejarDeEscuchar = escucharOtrasPestanas(() => window.location.replace('/'))
    if (IS_DEMO_MODE) return dejarDeEscuchar

    const supabase = createClient()
    let cuenta: string | null | undefined
    void supabase.auth.getSession().then(({ data }) => { cuenta = data.session?.user.id ?? null })

    async function comprobarCuenta() {
      if (document.visibilityState !== 'visible' || cuenta === undefined) return
      const { data } = await supabase.auth.getSession()
      const ahora = data.session?.user.id ?? null
      if (ahora !== cuenta) window.location.replace(ahora ? '/home' : '/')
    }
    document.addEventListener('visibilitychange', comprobarCuenta)
    return () => {
      dejarDeEscuchar()
      document.removeEventListener('visibilitychange', comprobarCuenta)
    }
  }, [])

  useEffect(() => {
    if (IS_DEMO_MODE) return

    let cancelled = false

    async function resolveFamily() {
      setIsResolvingFamily(true)
      setResolveError(null)
      try {
        const families = await supabaseRepos.family.getFamilies()
        if (cancelled) return

        if (families.length === 0) {
          router.replace('/onboarding')
          return
        }

        const stored = readActiveFamilyId()
        const nextFamilyId = families.some(family => family.id === stored)
          ? stored
          : families[0].id

        writeActiveFamilyId(nextFamilyId)
        setFamilyId(nextFamilyId)
        setFamiliasIniciales(families)
        setIsResolvingFamily(false)
      } catch (err) {
        if (cancelled) return
        setResolveError(err instanceof Error ? err.message : t.arranque.noSePudoResolverFamilia)
        setIsResolvingFamily(false)
      }
    }

    void resolveFamily()

    return () => {
      cancelled = true
    }
  }, [router, t])

  function switchFamily(newId: string) {
    writeActiveFamilyId(newId)
    setFamiliasIniciales(undefined)
    setFamilyId(newId)
    // El key={familyId} en StoreProvider provoca un remount limpio con el nuevo ID
  }

  // Buscar la familia y cargar sus datos son dos esperas seguidas y quien mira
  // no distingue una de otra, así que enseñan lo mismo: el esqueleto de la app.
  if (isResolvingFamily) {
    return <CargandoFarpi />
  }

  if (resolveError) {
    return <ErrorDeArranque title={t.arranque.noSePudoCargar} description={resolveError} />
  }

  return (
    // key={familyId} garantiza que StoreProvider se remonta al cambiar de familia,
    // re-ejecutando todos los useState initializers con el nuevo familyId.
    <StoreProvider
      key={familyId}
      familyId={familyId}
      familiasIniciales={familiasIniciales}
      switchFamily={switchFamily}
    >
      <div className="flex flex-col min-h-dvh bg-canvas">
        <TopBar />
        {/* Después de `TopBar` a propósito: con el mismo `z-50`, lo que va
            después se pinta encima, y la barra lateral tiene que tapar la
            esquina de la cabecera. Antes de `main`, también a propósito: así el
            velo de un sheet (`z-50` dentro de `main`) la cubre al abrirse. */}
        <SideNav />
        {/* `pb-20` es el hueco de la barra de abajo; en `lg` ya no hay barra
            abajo, y sí hay una a la izquierda. **Por debajo de `lg`, `overflow-x-clip`
            y no `overflow-y-auto`** (27-12-2026): en el móvil la que se desliza es la
            ventana, y un `main` con scroll propio (que nunca usaba) hacía que nada
            pudiera quedarse pegado al bajar —la cabecera del calendario y su tira de
            días—. `clip` recorta lo que se salga a lo ancho sin crear ese contenedor. */}
        <main className="flex-1 max-lg:overflow-x-clip lg:overflow-y-auto pb-20 pt-14 lg:pb-8 lg:pl-56">
          {children}
        </main>
        <SaveStatus />
        <BottomNav />
      </div>
    </StoreProvider>
  )
}
