'use client'

import { memo } from 'react'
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
 * (`TodayEvents`) y esta caja no se pinta. El `+` de apuntar no es suyo: va a su derecha, en `HomeView`.
 *
 * Desde el 27-12-2026 dice **solo cuánto falta** («Siguiente · en 4 h 30 min»), lo mismo que la línea del
 * móvil: el título y la hora están en la fila del plan, que va resaltada debajo.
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
          // **Solo la cuenta atrás** (27-12-2026): el título y la hora ya los dice la fila del plan, resaltada justo
          // debajo, en la primera columna, y decirlos aquí también era leer lo mismo dos veces a un palmo. La cabecera
          // contesta «¿cuánto falta?»; la fila, «¿qué y a qué hora?». Un plan que ya ha empezado dice «Ahora».
          <p data-siguiente className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-primary-strong">
            <span aria-hidden className="h-2 w-2 flex-shrink-0 rounded-full bg-primary-strong" />
            {falta.empezado ? t.siguiente.enCurso : `${t.siguiente.etiqueta} · ${t.siguiente.faltan(duracionCorta(falta.minutos))}`}
          </p>
        )}
      </div>
    </div>
  )
})
