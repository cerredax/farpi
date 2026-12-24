'use client'

import { memo } from 'react'
import { ChipTiempo } from '@/components/calendar/ChipTiempo'
import { useTiempo } from '@/hooks/useTiempo'
import { getLocalDateString } from '@/lib/date-utils'
import { useStore } from '@/lib/store-context'
import { lugarDeLaFamilia } from '@/lib/tiempo'

interface TiempoDeHoyProps {
  /** El reloj de la tarjeta, o `null` hasta que hidrata: nada de aquí se pinta antes. */
  ahora: Date | null
}

/**
 * El tiempo de hoy, **en el renglón que dejó la fecha** bajo el saludo de la tarjeta:
 * `🌧️ 🌡18°/14° · 💧57 % · de 16 a 19 h`. Es lo que se mira de pasada («¿llevo
 * paraguas?») y justo al lado del saludo se lee antes que en una fila aparte.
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
export const TiempoDeHoy = memo(function TiempoDeHoy({ ahora }: TiempoDeHoyProps) {
  const { family } = useStore()
  const lugar = lugarDeLaFamilia(family)
  const { dias, horas } = useTiempo(lugar)
  if (!lugar) return null

  const hoy = ahora ? getLocalDateString(ahora) : null
  return (
    <div className="min-w-0 lg:min-h-5">
      <ChipTiempo
        dia={hoy ? dias[hoy] : undefined}
        horas={hoy ? horas[hoy] : undefined}
        forma="hoy"
      />
    </div>
  )
})
