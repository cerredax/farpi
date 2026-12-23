'use client'

import { useEffect, useState } from 'react'
import { SIN_TIEMPO, tiempoPorDia, type LugarDelTiempo, type TiempoPorDia } from '@/lib/tiempo'
import { pedirPrevisionDelLugar } from '@/lib/tiempo-cliente'

/**
 * La previsión de la ciudad de la familia, por fecha (`tiempo['2026-12-23']`).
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
export function useTiempo(lugar: LugarDelTiempo | null): TiempoPorDia {
  const lat = lugar?.lat ?? null
  const lon = lugar?.lon ?? null
  const clave = lat === null || lon === null ? null : `${lat},${lon}`
  const [recibido, setRecibido] = useState<{ clave: string; dias: TiempoPorDia } | null>(null)

  useEffect(() => {
    if (clave === null || lat === null || lon === null) return
    let cancelado = false
    pedirPrevisionDelLugar(lat, lon)
      .then(dias => { if (!cancelado) setRecibido({ clave, dias: tiempoPorDia(dias) }) })
      .catch(() => { /* sin tiempo, sin chips: ver arriba */ })
    return () => { cancelado = true }
  }, [clave, lat, lon])

  return recibido && recibido.clave === clave ? recibido.dias : SIN_TIEMPO
}
