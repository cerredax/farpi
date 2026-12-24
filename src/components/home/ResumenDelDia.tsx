'use client'

import { memo } from 'react'
import { format } from 'date-fns'
import { siguientePlan } from '@/lib/events'
import { useT } from '@/lib/i18n/contexto'
import { cuantoFalta, duracionCorta } from '@/lib/inicio'
import type { Event } from '@/types'

interface ResumenDelDiaProps {
  /** Los planes de hoy, para saber cuál es el siguiente. */
  events: Event[]
  /** El reloj de la tarjeta, o `null` hasta que hidrata: nada de aquí se pinta antes. */
  ahora: Date | null
}

/**
 * Lo que se mira de pasada junto al saludo: cuál es el siguiente plan y cuánto falta.
 * (El tiempo de hoy es `TiempoDeHoy`, pegado al saludo.)
 *
 * **«Siguiente» solo se dice aquí desde `lg`.** En el móvil lo dice la fila del propio plan
 * (`TodayEvents`) y esta caja no se pinta. El `+` de apuntar ya no vive aquí (24-12-2026): está en
 * el rótulo de «Esta semana» (`SemanaDeInicio`).
 *
 * El siguiente plan era lo que había que **buscar** en la tarjeta: solo se
 * distinguía por el color de la fila. Aquí se lee sin bajar la vista.
 *
 * **Todo depende de `ahora`**, y por tanto nada se pinta antes de hidratar:
 * `/home` se prerenderiza y el HTML servido llevaría la hora del build. La fila
 * reserva su alto (44 px) aunque no haya nada, así que cuando llega el siguiente plan no se mueve
 * nada. (Eso, desde `lg`; en el móvil no se pinta.)
 */
export const ResumenDelDia = memo(function ResumenDelDia({ events, ahora }: ResumenDelDiaProps) {
  const t = useT().inicio
  const proximo = ahora ? siguientePlan(events, ahora) : null
  const falta = proximo && ahora ? cuantoFalta(proximo, ahora) : null

  return (
    // En el móvil esta caja no se pinta: «Siguiente» se dice en la fila del propio plan (`TodayEvents`).
    <div className="hidden lg:flex lg:min-h-11 lg:min-w-0 lg:flex-1 lg:items-center">
      <div className="min-w-0 flex-1">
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
    </div>
  )
})
