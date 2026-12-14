'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MoreHorizontal } from 'lucide-react'
import { useT } from '@/lib/i18n/contexto'
import { SECCIONES_MOVIL } from './secciones'
import { MoreMenu } from './MoreMenu'

/**
 * Cada pastilla de la barra, la misma para los cinco enlaces y para "Más".
 * Vive fuera del componente para que el botón de `MoreMenu` no tenga que
 * repetir las clases: la sexta pastilla no puede parecerse a las otras cinco,
 * tiene que ser igual.
 */
function claseItem(activa: boolean) {
  return `flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
    activa ? 'text-primary-strong' : 'text-muted hover:text-ink'
  }`
}

/*
 * La etiqueta usa todo el ancho de su botón para que las seis quepan en móvil.
 */
const CLASE_ETIQUETA = 'text-[11px] font-semibold leading-tight'
const CLASE_ICONO = 'flex h-7 w-10 items-center justify-center rounded-full'

export function BottomNav() {
  const pathname = usePathname()
  const t = useT()

  // `lg:hidden`: desde ahí manda `SideNav`, la columna de la izquierda. Por
  // debajo de `lg` esto es exactamente lo que era.
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-line safe-area-pb lg:hidden">
      <div className="flex items-center justify-around h-16 max-w-lg mx-auto px-2">
        {SECCIONES_MOVIL.map(({ href, clave, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link key={href} href={href} className={claseItem(active)} aria-current={active ? 'page' : undefined}>
              <span className={`${CLASE_ICONO} ${active ? 'bg-primary-line' : ''}`} aria-hidden>
                <Icon size={22} strokeWidth={active ? 2.5 : 1.8} />
              </span>
              <span className={CLASE_ETIQUETA}>{t.secciones[clave]}</span>
            </Link>
          )
        })}

        {/* La sexta: Finanzas, Notas, Cumpleaños, Documentos, Ajustes y cerrar
            sesión. No se marca activa en ninguna de esas rutas —no es una
            pantalla, es por dónde se llega— y marcarla haría creer que la barra
            tiene una sección llamada "Más". */}
        <MoreMenu className={claseItem(false)}>
          <span className={CLASE_ICONO} aria-hidden>
            <MoreHorizontal size={22} strokeWidth={1.8} />
          </span>
          <span className={CLASE_ETIQUETA}>{t.navegacion.mas}</span>
        </MoreMenu>
      </div>
    </nav>
  )
}
