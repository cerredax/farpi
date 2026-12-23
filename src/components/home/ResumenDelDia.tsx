'use client'

import { memo } from 'react'
import { format } from 'date-fns'
import { Plus } from 'lucide-react'
import { ChipTiempo } from '@/components/calendar/ChipTiempo'
import { useTiempo } from '@/hooks/useTiempo'
import { getLocalDateString } from '@/lib/date-utils'
import { siguientePlan } from '@/lib/events'
import { useT } from '@/lib/i18n/contexto'
import { cuantoFalta, duracionCorta } from '@/lib/inicio'
import { useStore } from '@/lib/store-context'
import { lugarDeLaFamilia } from '@/lib/tiempo'
import type { Event } from '@/types'

interface ResumenDelDiaProps {
  /** Los planes de hoy, para saber cuál es el siguiente. */
  events: Event[]
  /** El reloj de la tarjeta, o `null` hasta que hidrata: nada de aquí se pinta antes. */
  ahora: Date | null
  /** Abre el menú de apuntar algo. **Sin él no hay botón.** */
  onAlta?: () => void
}

/**
 * Lo que se mira de pasada bajo el saludo: el tiempo de hoy, cuál es el siguiente
 * plan y cuánto falta, y el `+` para apuntar algo.
 *
 * El tiempo y el siguiente plan eran lo que había que **buscar** en la tarjeta:
 * el tiempo no salía en Inicio y el siguiente solo se distinguía por el color de
 * la fila. Aquí se leen sin bajar la vista.
 *
 * **Todo depende de `ahora`**, y por tanto nada se pinta antes de hidratar:
 * `/home` se prerenderiza y el HTML servido llevaría la hora del build. La fila
 * mide lo que el `+` (44 px) aunque no haya nada a su izquierda, así que cuando
 * llegan el tiempo o el siguiente plan no se mueve nada.
 *
 * **El tiempo se calla sin ciudad**, que es lo normal hasta que alguien la elige
 * en Ajustes, y si el proveedor no contesta: `useTiempo` devuelve vacío y no hay
 * chip. No es un error de la pantalla.
 *
 * El `+` vive aquí, arriba, y no flotando: es la regla de `ViewHeader` aplicada a la
 * única pantalla que no tiene uno. Con la cabecera de la app (`TopBar`) no cabía,
 * porque los sheets que abre cuelgan de esta pantalla.
 */
export const ResumenDelDia = memo(function ResumenDelDia({ events, ahora, onAlta }: ResumenDelDiaProps) {
  const t = useT().inicio
  const { family } = useStore()
  const { dias, horas } = useTiempo(lugarDeLaFamilia(family))

  const hoy = ahora ? getLocalDateString(ahora) : null
  const tiempoDeHoy = hoy ? dias[hoy] : undefined
  const proximo = ahora ? siguientePlan(events, ahora) : null
  const falta = proximo && ahora ? cuantoFalta(proximo, ahora) : null

  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <div className="min-w-0 flex-1 space-y-1 lg:flex lg:items-center lg:gap-5 lg:space-y-0">
        {tiempoDeHoy && (
          <ChipTiempo dia={tiempoDeHoy} horas={hoy ? horas[hoy] : undefined} forma="hoy" className="lg:flex-shrink-0" />
        )}
        {proximo && falta && (
          // **En el móvil solo dice cuánto falta** («Siguiente · en 4 h 30 min»): el
          // plan ya está resaltado debajo, con su título y su hora, y a 390 px el
          // renglón entero no cabe junto al `+` —el título salía como «Reuni…»—.
          // Desde `lg` cabe todo y se lee entero. Un plan que **ya ha empezado** no
          // tiene cuenta atrás que decir, así que ahí el título sí va siempre.
          // Solo el título cede si no cabe: la hora y lo que falta son lo que se
          // viene a leer, y un `truncate` en el renglón entero se los comería.
          <p className="flex min-w-0 items-baseline gap-1 text-sm">
            <span className="flex-shrink-0 font-semibold text-muted">
              {falta.empezado ? t.siguiente.enCurso : t.siguiente.etiqueta}
              <span className={falta.empezado ? '' : 'max-lg:hidden'}>:</span>
            </span>
            <span className={`min-w-0 truncate font-bold text-ink ${falta.empezado ? '' : 'max-lg:hidden'}`}>{proximo.title}</span>
            <span className={`flex-shrink-0 font-semibold text-muted ${falta.empezado ? '' : 'max-lg:hidden'}`}>
              · {format(new Date(proximo.start_at), 'HH:mm')}
            </span>
            {!falta.empezado && (
              <span className="flex-shrink-0 font-semibold text-muted">· {t.siguiente.faltan(duracionCorta(falta.minutos))}</span>
            )}
          </p>
        )}
      </div>

      {onAlta && (
        <button
          type="button"
          onClick={onAlta}
          aria-label={t.alta.boton}
          aria-haspopup="dialog"
          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-primary-strong text-white shadow-md transition-colors hover:bg-primary-deep"
        >
          <Plus size={20} />
        </button>
      )}
    </div>
  )
})
