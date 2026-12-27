'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { ChevronRight, Settings, LogOut } from 'lucide-react'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { useIsClient } from '@/hooks/useIsClient'
import { IS_DEMO_MODE } from '@/lib/supabase/client'
import { useCerrarSesion } from '@/hooks/useCerrarSesion'
import { ROUTES } from '@/lib/constants'
import { SECCIONES_EN_MAS } from './secciones'
import { useT } from '@/lib/i18n/contexto'

/** Una fila del menú: icono, etiqueta y el chevrón que dice que lleva a otro sitio. */
function Fila({ href, label, icon: Icon, separada, onIr }: {
  href: string
  label: string
  icon: typeof Settings
  separada?: boolean
  onIr: () => void
}) {
  return (
    <Link
      href={href}
      onClick={onIr}
      className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-sm font-semibold text-ink transition-colors hover:bg-canvas ${
        separada ? 'border-t border-hairline' : ''
      }`}
    >
      <span className="flex min-w-0 items-center gap-3">
        <Icon size={16} strokeWidth={2} className="flex-shrink-0 text-muted" aria-hidden />
        <span className="min-w-0 truncate">{label}</span>
      </span>
      <ChevronRight size={16} strokeWidth={2.4} className="flex-shrink-0 text-muted" aria-hidden />
    </Link>
  )
}

/**
 * "Más": la última pastilla de la barra de abajo, y todo lo que no cabe en ella.
 *
 * Lleva las secciones que no caben en la barra, Ajustes y cerrar sesión. En
 * escritorio no se usa: `SideNav` las enseña todas.
 *
 * Son **tres tarjetas y no una lista** porque no son lo mismo: las secciones de
 * la casa, Ajustes (cómo se configura la app, no una sección) y cerrar sesión
 * (salir, no ir a un sitio). Ajustes es una sola fila que lleva a `/settings`;
 * elegir pestaña es cosa de `SettingsView`.
 *
 * El botón lo pinta quien lo usa (`children`), que es `BottomNav`: así la
 * pastilla es igual que las de al lado sin que sus clases vivan en dos archivos.
 */
export function MoreMenu({ className, ariaCurrent = false, children }: { className?: string; ariaCurrent?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const enElNavegador = useIsClient()
  const t = useT()

  // A la portada recargando; y si no se cierra, se dice (`useCerrarSesion`).
  const { cerrarSesion, saliendo, error } = useCerrarSesion()

  const sheet = (
    <BottomSheet open={open} title={t.navegacion.mas} onClose={() => setOpen(false)} historial={false}>
      <div className="space-y-4 px-5 pt-1 pb-8">
        <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
          {/* Enlaces y no botones (se abren en otra pestaña). Salen de
              `SECCIONES_EN_MAS` para no apuntar lo mismo en dos sitios. */}
          {SECCIONES_EN_MAS.map(({ href, clave, icon: Icon }, i) => (
            <Fila key={href} href={href} label={t.secciones[clave]} icon={Icon} separada={i > 0} onIr={() => setOpen(false)} />
          ))}
        </div>

        <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
          <Fila href={ROUTES.settings} label={t.secciones.ajustes} icon={Settings} onIr={() => setOpen(false)} />
        </div>

        {/* En demo no hay sesión que cerrar. */}
        {!IS_DEMO_MODE && (
          <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
            <button
              type="button"
              onClick={cerrarSesion}
              disabled={saliendo}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-semibold text-ink transition-colors hover:bg-canvas disabled:opacity-60"
            >
              <LogOut size={16} strokeWidth={2} className="flex-shrink-0 text-muted" />
              {saliendo ? t.navegacion.cerrandoSesion : t.navegacion.cerrarSesion}
            </button>
            {error && <p role="alert" className="px-4 pb-3 text-xs leading-relaxed text-danger-strong">{error}</p>}
          </div>
        )}
      </div>
    </BottomSheet>
  )

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-current={ariaCurrent ? 'true' : undefined}
        className={className}
      >
        {children}
      </button>

      {/* El sheet se pinta en el `body`: `BottomNav` es `fixed z-50` y crea
          contexto de apilamiento, así que dentro de ella la barra taparía la
          última fila. El `lg:hidden` lo oculta en escritorio, donde no hay barra. */}
      {enElNavegador && createPortal(<div className="lg:hidden">{sheet}</div>, document.body)}
    </>
  )
}
