'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { useT } from '@/lib/i18n/contexto'
import { BotonAlta } from '@/components/ui/BotonAlta'
import { ID_ACCIONES_CABECERA } from '@/components/layout/TopBar'

/**
 * La cabecera del calendario: dónde estás, cómo moverte, qué enseñar y cómo añadir.
 * **Una sola fila**, en móvil y en escritorio, y una sola cabecera para las dos
 * columnas de escritorio (el `+` no se repite en la agenda). De izquierda a derecha:
 * flecha atrás, título, flecha adelante, selector de vista y `+`; el selector es un
 * desplegable en móvil y tres pastillas en escritorio (ver `SelectorDeVista`).
 *
 * **En móvil el desplegable no está en esta fila sino en la cabecera de la app** (24-12-2026), a la
 * derecha de «Calendario», donde no había nada: así el título del mes gana ese ancho (cabe «31 ago – 6
 * sep» con el botón «Hoy» a la vista) sin gastar una fila más.
 */

const sinSuscripcion = () => () => {}

/**
 * Qué enseña el calendario. En escritorio son tres (Día, Semana, Mes); en móvil se
 * añade **Agenda**, la lista continua.
 */
export type VistaCalendario = 'agenda' | 'dia' | 'semana' | 'mes'


/**
 * El selector de vista en móvil: **un botón que dice cuál está puesta** y despliega
 * las cuatro. Una banda de cuatro pastillas se comía ~48 px de una pantalla de 390 y
 * en la fila del título no caben (dejarían unos 110 px a "31 de ago – 6 de septiembre"
 * y las flechas bailarían a cada paso). En escritorio las tres pastillas caben de sobra.
 */
function SelectorDeVista({ vista, vistas, onVista }: {
  vista: VistaCalendario
  vistas: VistaCalendario[]
  onVista: (vista: VistaCalendario) => void
}) {
  const t = useT().calendario
  const [abierto, setAbierto] = useState(false)
  const caja = useRef<HTMLDivElement>(null)

  // Cerrar al tocar fuera y con Escape. `pointerdown` y no `click`: con `click`, tocar
  // otro botón de la cabecera lo activaría con el menú todavía abierto encima.
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false)
    }
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', escape)
    }
  }, [abierto])

  return (
    <div ref={caja} className="relative flex-shrink-0 lg:hidden">
      <button
        type="button"
        onClick={() => setAbierto(a => !a)}
        aria-haspopup="menu"
        aria-expanded={abierto}
        className="flex h-11 items-center gap-1 rounded-2xl bg-surface px-2.5 text-sm font-bold text-ink transition-colors active:bg-line"
      >
        {t.vistas[vista]}
        <ChevronDown size={16} strokeWidth={2.5} className={`text-muted transition-transform ${abierto ? 'rotate-180' : ''}`} aria-hidden />
      </button>

      {abierto && (
        <div
          role="menu"
          aria-label={t.cabecera.queEnsena}
          className="absolute right-0 top-full z-30 mt-1 min-w-36 overflow-hidden rounded-2xl border border-line bg-white py-1 shadow-lg"
        >
          {vistas.map(valor => (
            <button
              key={valor}
              type="button"
              role="menuitemradio"
              aria-checked={vista === valor}
              onClick={() => { onVista(valor); setAbierto(false) }}
              className={`flex w-full items-center px-4 py-2.5 text-left text-sm font-bold transition-colors active:bg-surface ${
                vista === valor ? 'text-primary-strong' : 'text-ink'
              }`}
            >
              {t.vistas[valor]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

interface CalendarHeaderProps {
  /** Qué estás mirando, escrito: el mes, la semana o el día. Lo calcula `CalendarView`, que es quien sabe la vista. */
  titulo: string
  vista: VistaCalendario
  onVista: (vista: VistaCalendario) => void
  /** Qué vistas se ofrecen. Móvil y escritorio no ofrecen las mismas. */
  vistas: VistaCalendario[]
  /** Qué recorren las flechas, para su etiqueta accesible: "Semana anterior". */
  unidad: 'mes' | 'semana' | 'dia'
  onPrev: () => void
  onNext: () => void
  /** La búsqueda global de Agenda no cambia de resultados al pasar de mes. */
  navegacionPausada: boolean
  /** Volver al presente. Solo se pinta cuando hace falta (`fueraDeHoy`). */
  onHoy: () => void
  /** Si lo que se está mirando **no contiene hoy**: lo sabe `CalendarView`, que conoce la vista. */
  fueraDeHoy: boolean
  onAdd: () => void
  /**
   * **Pegada arriba en el móvil** (27-12-2026), en Día y Semana: el eje mide ~1.300 px y, al bajar
   * —la página baja sola hasta la hora actual—, el título con la fecha, las flechas y el `+` se
   * iban de la pantalla. `top-9` con `pt-5` deja la fila justo bajo la barra de la app (36 + 20 =
   * 56 px): el relleno de arriba queda debajo de ella y lo que se ve pegado son 52 px.
   */
  fija?: boolean
}

export function CalendarHeader({ titulo, vista, onVista, vistas, unidad, onPrev, onNext, navegacionPausada, onHoy, fueraDeHoy, onAdd, fija = false }: CalendarHeaderProps) {

  const t = useT().calendario
  // El desplegable de móvil se pinta en la cabecera de la app, no aquí. Se lee con `useSyncExternalStore` y no
  // con un `getElementById` en el render porque en el primer pintado la cabecera todavía no está en el DOM
  // (se monta en la misma pasada): React vuelve a mirar al terminar y entonces sí está. En el servidor, nada.
  const cabecera = useSyncExternalStore(sinSuscripcion, () => document.getElementById(ID_ACCIONES_CABECERA), () => null)
  const FLECHA = 'flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-muted transition-colors enabled:hover:bg-line enabled:active:bg-grip disabled:opacity-40'

  const anterior = (
    <button type="button" onClick={onPrev} disabled={navegacionPausada} aria-label={t.cabecera.anterior[unidad]} className={FLECHA}>
      <ChevronLeft size={20} strokeWidth={2} />
    </button>
  )
  const siguiente = (
    <button type="button" onClick={onNext} disabled={navegacionPausada} aria-label={t.cabecera.siguiente[unidad]} className={FLECHA}>
      <ChevronRight size={20} strokeWidth={2} />
    </button>
  )

  return (
    <div
      data-cabecera-calendario
      className={`px-4 pt-5 lg:px-0 lg:pt-0 ${fija ? 'sticky top-9 z-30 bg-canvas pb-2 lg:static lg:bg-transparent lg:pb-0' : ''}`}
    >
      {/* Una sola fila para las dos versiones: el título con sus flechas y, a la derecha,
          el selector y el `+`. */}
      {/* El hueco entre grupos es más corto en móvil: a 390 px la fila lleva cinco cosas
          y, con el botón "Hoy", los tres huecos de 8 px salían del único sitio que puede
          ceder, el título. Los 12 px que se ahorran hacen que quepa "Ago 2026" entero. */}
      <div className="flex items-center justify-between gap-1 lg:gap-2">
        {/**
          * **Las flechas no se mueven de sitio**: el grupo ocupa el ancho libre y el título
          * se estira dentro, así que izquierda y derecha caen siempre en el mismo píxel
          * (si el grupo midiera lo que el texto, la flecha de siguiente se desplazaría a
          * cada toque). En escritorio se topa a 24 rem; ahí caben todos los títulos.
          */}
        <div className="flex min-w-0 flex-1 items-center gap-0.5 lg:max-w-sm">
          {anterior}
          <h2 className="min-w-0 flex-1 truncate px-0.5 text-base font-extrabold tracking-tight text-ink lg:px-1">{titulo}</h2>
          {siguiente}
        </div>

        {/**
          * **Volver a hoy**: solo aparece cuando sirve de algo (un botón que no hace nada
          * es ruido en una fila que ya va justa a 390 px) y su aparición avisa de que te
          * has ido lejos. Va pegado a las flechas porque es navegación; entra ocupando su
          * sitio y el título se encoge (`min-w-0 truncate`). Mide 44 de alto, como el resto de
          * controles del móvil (era de 36 hasta el 27-12-2026).
          */}
        {fueraDeHoy && (
          <button
            type="button"
            onClick={onHoy}
            className="h-11 min-w-11 flex-shrink-0 rounded-full bg-surface px-3 text-xs font-bold text-ink transition-colors hover:bg-line active:bg-grip"
          >
            {t.cabecera.hoy}
          </button>
        )}

        {/* En escritorio el selector va en esta misma fila, a la derecha: tres pestañas y sitio de sobra. */}
        <div className="ml-auto hidden gap-1 rounded-2xl bg-surface p-1 lg:flex">
          {vistas.map(valor => (
            <button
              key={valor}
              type="button"
              onClick={() => onVista(valor)}
              aria-pressed={vista === valor}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                vista === valor ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              {t.vistas[valor]}
            </button>
          ))}
        </div>

        {cabecera && createPortal(<SelectorDeVista vista={vista} vistas={vistas} onVista={onVista} />, cabecera)}

        <BotonAlta onClick={onAdd} label={t.apuntarAlgo} className="ml-1 lg:ml-2" />
      </div>
    </div>
  )
}
