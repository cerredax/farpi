'use client'

import { memo } from 'react'
import { format } from 'date-fns'
import { Plus } from 'lucide-react'
import { siguientePlan } from '@/lib/events'
import { useT } from '@/lib/i18n/contexto'
import { cuantoFalta, duracionCorta } from '@/lib/inicio'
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
 * Lo que se mira de pasada bajo el saludo: cuál es el siguiente plan y cuánto falta,
 * y el `+` para apuntar algo. (El tiempo de hoy es `TiempoDeHoy`, pegado al saludo.)
 *
 * **«Siguiente» solo se dice aquí desde `lg`.** En el móvil lo dice la fila del propio plan
 * (`TodayEvents`) y esta caja desaparece (`contents`): queda el `+`, que es una celda de la
 * rejilla de la cabecera, en la fila del tiempo.
 *
 * El siguiente plan era lo que había que **buscar** en la tarjeta: solo se
 * distinguía por el color de la fila. Aquí se lee sin bajar la vista.
 *
 * **Todo depende de `ahora`**, y por tanto nada se pinta antes de hidratar:
 * `/home` se prerenderiza y el HTML servido llevaría la hora del build. La fila
 * mide lo que el `+` (44 px) aunque no haya nada a su izquierda, así que cuando
 * llega el siguiente plan no se mueve nada. (Eso, desde `lg`; en el móvil no hay fila propia.)
 *
 * El `+` vive aquí, arriba, y no flotando: es la regla de `ViewHeader` aplicada a la
 * única pantalla que no tiene uno. Con la cabecera de la app (`TopBar`) no cabía,
 * porque los sheets que abre cuelgan de esta pantalla.
 */
export const ResumenDelDia = memo(function ResumenDelDia({ events, ahora, onAlta }: ResumenDelDiaProps) {
  const t = useT().inicio
  const proximo = ahora ? siguientePlan(events, ahora) : null
  const falta = proximo && ahora ? cuantoFalta(proximo, ahora) : null

  return (
    // En el móvil esta caja **no existe** (`contents`): el `+` es una celda más de la rejilla de la
    // cabecera, en la fila del tiempo (`HomeView`), y «Siguiente» ya no se dice aquí sino en la fila del
    // propio plan (`TodayEvents`). Desde `lg` vuelve a ser la fila de siempre: la línea y el `+`.
    <div className="contents lg:flex lg:min-h-11 lg:items-center lg:justify-between lg:gap-3">
      <div className="hidden min-w-0 flex-1 lg:block">
        {proximo && falta && (
          // Entera, con título y hora, porque aquí sí cabe. Un plan que **ya ha empezado** no tiene cuenta
          // atrás que decir: dice «Ahora» y cuál es. Solo el título cede si no cabe: la hora y lo que falta
          // son lo que se viene a leer, y un `truncate` en el renglón entero se los comería.
          <p data-siguiente className="flex min-w-0 items-baseline gap-1 text-sm">
            <span className="flex-shrink-0 font-semibold text-muted">
              {falta.empezado ? t.siguiente.enCurso : t.siguiente.etiqueta}:
            </span>
            <span className="min-w-0 truncate font-bold text-ink">{proximo.title}</span>
            <span className="flex-shrink-0 font-semibold text-muted">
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
          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-primary-strong text-white shadow-md transition-colors hover:bg-primary-deep max-lg:col-start-2 max-lg:row-start-2"
        >
          <Plus size={20} />
        </button>
      )}
    </div>
  )
})
