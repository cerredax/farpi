'use client'

import { memo } from 'react'
import { ChevronRight } from 'lucide-react'
import { ChipTiempo, useEtiquetaDelTiempo } from '@/components/calendar/ChipTiempo'
import { useT } from '@/lib/i18n/contexto'
import { useTiempo } from '@/hooks/useTiempo'
import { getLocalDateString } from '@/lib/date-utils'
import { useStore } from '@/lib/store-context'
import { lugarDeLaFamilia } from '@/lib/tiempo'

interface TiempoDeHoyProps {
  /** El reloj de la tarjeta, o `null` hasta que hidrata: nada de aquí se pinta antes. */
  ahora: Date | null
  /** Abrir el tiempo de hoy en breve (`TiempoDelDiaSheet`: la ciudad, la máxima y la mínima, la lluvia y sus tramos). */
  onVerDetalle: () => void
}

/**
 * El tiempo de hoy, **junto al saludo de la tarjeta**: «🌧️ Madrid · 18°/14°» y, debajo,
 * «Lluvia posible de 16 a 19 h · hasta 57 %». Es lo que se mira de pasada («¿llevo
 * paraguas?») y junto al saludo se lee antes que en una fila aparte.
 *
 * **Se calla sin ciudad**, que es lo normal hasta que alguien la elige en Ajustes, y si
 * el proveedor no contesta: `useTiempo` devuelve vacío y no hay chip. No es un error de
 * la pantalla. **Con ciudad reserva su renglón** (20 px) desde el primer pintado, para
 * que cuando llega la previsión no se mueva nada de lo de debajo; sin ciudad no reserva
 * nada, que es un hueco en blanco bajo el saludo.
 *
 * **En el móvil va bajo el saludo, a la izquierda del `+`**: el dibujo grande y, a su derecha, las
 * temperaturas encima y la lluvia debajo. Es una celda de la rejilla de la cabecera (`HomeView`) y no una
 * línea suelta. Sin píldora ni fondo (24-12-2026): ya está sobre la tarjeta blanca de hoy. Desde `lg` es una
 * línea bajo el saludo.
 */
export const TiempoDeHoy = memo(function TiempoDeHoy({ ahora, onVerDetalle }: TiempoDeHoyProps) {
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
    <div className="min-w-0 lg:min-h-5">
      {dia && etiqueta ? (
        <button
          type="button"
          onClick={onVerDetalle}
          aria-label={`${t.deLaCiudad(ciudad)}: ${etiqueta}. ${t.verDetalle(ciudad)}`}
          data-ver-tiempo-de-hoy
          className="-mx-1 flex min-h-11 min-w-0 items-center rounded-xl px-1 text-left transition-colors hover:bg-canvas"
        >
          <ChipTiempo dia={dia} horas={horasDeHoy} forma="hoy" ciudad={ciudad} />
          <ChevronRight size={14} strokeWidth={2.4} aria-hidden data-pista-de-toque className="ml-0.5 flex-shrink-0 self-center text-muted" />
        </button>
      ) : null}
    </div>
  )
})
