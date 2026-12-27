/**
 * Cuánto hay que desplazar la pantalla para que se vea **el principio** de un bloque: su encabezado y sus
 * primeras filas, y nada más (27-12-2026).
 *
 * Nace del detalle del día del calendario: en el móvil, tocar un día de las últimas semanas del mes pintaba
 * su detalle debajo del pliegue, tapado por la barra de navegación, y parecía que no había pasado nada. Un
 * `scrollIntoView` lo arreglaba a costa de mandar el mes entero fuera de la pantalla, que es justo lo que
 * se estaba mirando. Así que se desplaza **lo justo**: si el principio ya se ve, cero; si no, lo que falte
 * para que asome, sin subir nunca su borde de arriba por encima del techo.
 *
 * Todo en píxeles del viewport, como los da `getBoundingClientRect`. Un número positivo baja la pantalla y uno
 * negativo la sube.
 */
export function desplazamientoParaVer({ arriba, alto, techo, suelo, cuanto }: {
  /** Dónde empieza el bloque. */
  arriba: number
  /** Lo que mide entero. */
  alto: number
  /** Lo primero que se ve: por debajo de la cabecera fija. */
  techo: number
  /** Lo último que se ve: por encima de la barra de abajo. */
  suelo: number
  /** Cuánto del bloque tiene que verse: el encabezado y las primeras filas. */
  cuanto: number
}): number {
  // Si el hueco es más bajo que lo que se pide, basta con que se vea lo que quepa.
  const fin = arriba + Math.min(alto, cuanto, Math.max(0, suelo - techo))
  if (arriba < techo) return arriba - techo
  if (fin <= suelo) return 0
  return Math.min(fin - suelo, arriba - techo)
}
