'use client'

import { memo } from 'react'
import { ChevronRight } from 'lucide-react'
import { ChipTiempo, useEtiquetaDelTiempo } from '@/components/calendar/ChipTiempo'
import { useT } from '@/lib/i18n/contexto'
import { useTiempo } from '@/hooks/useTiempo'
import { extractTime, getLocalDateString } from '@/lib/date-utils'
import { useStore } from '@/lib/store-context'
import { lugarDeLaFamilia } from '@/lib/tiempo'
import { planesConLluvia } from '@/lib/timeline'
import type { Event } from '@/types'

interface TiempoDeHoyProps {
  /** El reloj de la tarjeta, o `null` hasta que hidrata: nada de aquí se pinta antes. */
  ahora: Date | null
  /** Abrir el tiempo de hoy en breve (`TiempoDelDiaSheet`: la ciudad, la máxima y la mínima, la lluvia y sus tramos). */
  onVerDetalle: () => void
  /** Los planes de hoy, para decir cuál coincide con la lluvia (solo los que tienen hora, y solo con las horas del día). */
  events: Event[]
  className?: string
}

/**
 * El tiempo de hoy, **en la cabecera de la tarjeta**: «🌧️ Madrid · Máx. 18° · Mín. 14°» y, debajo,
 * «Lluvia posible de 16 a 19 h · Hasta 57 %». Es lo que se mira de pasada («¿llevo paraguas?»).
 *
 * **Se calla sin ciudad**, que es lo normal hasta que alguien la elige en Ajustes, y si
 * el proveedor no contesta: `useTiempo` devuelve vacío y no hay chip. No es un error de
 * la pantalla. **Con ciudad reserva su renglón** (20 px) desde el primer pintado, para
 * que cuando llega la previsión no se mueva nada de lo de debajo; sin ciudad no reserva
 * nada, que es un hueco en blanco bajo el saludo.
 *
 * **En el móvil tiene su propia fila, bajo el saludo y el `+`** (27-12-2026), de lado a lado de la tarjeta:
 * el dibujo y, a su derecha, «Madrid · Máx. 18° · Mín. 14°», «Lluvia posible de 16 a 19 h · Hasta 57 %» y,
 * **solo si un plan con hora cae en la lluvia**, «Coincide con Reunión de vecinos a las 18:30» (con varios, se
 * cuentan: los nombres están en el detalle). Compartía renglón con el `+` y la lluvia se partía en tres
 * líneas. Sin píldora ni fondo (24-12-2026): ya está sobre la tarjeta blanca de hoy. Desde `lg` va junto al
 * saludo, como antes.
 */
export const TiempoDeHoy = memo(function TiempoDeHoy({ ahora, onVerDetalle, events, className = '' }: TiempoDeHoyProps) {
  const t = useT().calendario.tiempo
  const { family } = useStore()
  const lugar = lugarDeLaFamilia(family)
  const { dias, horas } = useTiempo(lugar)
  const etiquetaDe = useEtiquetaDelTiempo()
  if (!lugar) return null

  const hoy = ahora ? getLocalDateString(ahora) : null
  const dia = hoy ? dias[hoy] : undefined
  const horasDeHoy = hoy ? horas[hoy] : undefined
  // «Madrid» y no «Madrid, Comunidad de Madrid»: es la ciudad de la casa y no hace falta la región.
  const ciudad = lugar.nombre.split(',')[0]
  const etiqueta = etiquetaDe(dia, horasDeHoy)
  const coinciden = hoy ? planesConLluvia(events, hoy, horasDeHoy) : []
  const [primero] = coinciden
  const coincide = coinciden.length > 1 ? t.coincidenPlanes(coinciden.length)
    : primero ? `${t.coincideCon} ${primero.event.title} ${t.aLas(extractTime(primero.event.start_at))}`
    : null
  /*
   * **Es un botón** (27-12-2026): abre el tiempo de hoy en un sheet, que dice la mínima, la lluvia por
   * tramos, qué planes caen en ella y de dónde es el tiempo. **No mueve la página ni cambia el día elegido
   * en «Esta semana»**, que es lo que hacía cuando bajaba hasta su detalle. Lleva un chevrón pequeño a la
   * derecha: la única pista de que se puede tocar, sin convertirlo en un botón que pese más que el saludo.
   * Lleva la ciudad delante porque no es la ubicación del
   * móvil sino la de la casa, elegida en Ajustes → Casa, y en el móvil no se decía en ningún sitio.
   * Sin previsión (aún no ha llegado o el proveedor no contesta) no hay botón: nada que abrir.
   */
  return (
    <div className={`min-w-0 lg:min-h-5 ${className}`}>
      {dia && etiqueta ? (
        <button
          type="button"
          onClick={onVerDetalle}
          aria-label={`${t.deLaCiudad(ciudad)}: ${etiqueta}.${coincide ? ` ${coincide}.` : ''} ${t.verDetalle(ciudad)}`}
          data-ver-tiempo-de-hoy
          className="-mx-1 flex min-h-11 w-[calc(100%+0.5rem)] min-w-0 items-center rounded-xl px-1 text-left transition-colors hover:bg-canvas lg:w-auto"
        >
          <ChipTiempo
            dia={dia}
            horas={horasDeHoy}
            forma="hoy"
            ciudad={ciudad}
            className="min-w-0"
            pie={coincide && (
              // El título es lo que se recorta si no cabe; «Coincide con» y la hora se leen siempre.
              <span data-coincide-con-lluvia className="flex min-w-0 gap-1 text-xs font-semibold text-ink lg:text-[13px]">
                {primero && coinciden.length === 1 ? (
                  <>
                    <span className="flex-shrink-0">{t.coincideCon}</span>{' '}
                    <span className="min-w-0 truncate font-bold">{primero.event.title}</span>{' '}
                    <span className="flex-shrink-0">{t.aLas(extractTime(primero.event.start_at))}</span>
                  </>
                ) : coincide}
              </span>
            )}
          />
          {/* En el móvil, en el borde derecho de la fila: es la pista de que la fila entera se toca. */}
          <ChevronRight size={16} strokeWidth={2.4} aria-hidden data-pista-de-toque className="ml-auto flex-shrink-0 self-center pl-0.5 text-muted lg:ml-0.5" />
        </button>
      ) : null}
    </div>
  )
})
