'use client'

import { useEffect, useState } from 'react'
import {
  SIN_PREVISION,
  tiempoPorDia,
  tiempoPorHora,
  type LugarDelTiempo,
  type PrevisionPorFecha,
} from '@/lib/tiempo'
import { pedirPrevisionDelLugar } from '@/lib/tiempo-cliente'

/**
 * La previsión de la ciudad de la familia: **cada día y, de los cuatro primeros, cada
 * hora**, por fecha (`dias['2026-12-23']`, `horas['2026-12-23']`).
 *
 * **Que falle no es un error de la pantalla**: sin ciudad, sin red o con el proveedor
 * caído devuelve el mapa vacío y el calendario se pinta igual, sin chips. Por eso el
 * `catch` no escribe en la consola: `e2e/runtime.spec.ts` tumba la suite ante cualquier
 * `console.error`, y un fallo de un servidor ajeno no es de esta app.
 *
 * Pide **una vez al abrir** (y otra si cambia la ciudad). El navegador y el servidor
 * ya guardan la respuesta un cuarto de hora y media hora, así que volver a la
 * pantalla no vuelve a salir a ningún sitio. Si la ciudad cambia, el mapa de la
 * anterior no se enseña ni un instante: se compara la clave de lo que llegó con la de
 * lo que se pide.
 */
export function useTiempo(lugar: LugarDelTiempo | null): PrevisionPorFecha {
  const lat = lugar?.lat ?? null
  const lon = lugar?.lon ?? null
  const clave = lat === null || lon === null ? null : `${lat},${lon}`
  const [recibido, setRecibido] = useState<{ clave: string; prevision: PrevisionPorFecha } | null>(null)

  useEffect(() => {
    if (clave === null || lat === null || lon === null) return
    let cancelado = false
    pedirPrevisionDelLugar(lat, lon)
      .then(({ dias, horas }) => {
        if (!cancelado) setRecibido({ clave, prevision: { dias: tiempoPorDia(dias), horas: tiempoPorHora(horas) } })
      })
      .catch(() => { /* sin tiempo, sin chips: ver arriba */ })
    return () => { cancelado = true }
  }, [clave, lat, lon])

  return recibido && recibido.clave === clave ? recibido.prevision : SIN_PREVISION
}
