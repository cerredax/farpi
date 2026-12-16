/**
 * El botón atrás del sistema cierra el sheet abierto en vez de sacar de la pantalla.
 *
 * Cada sheet que se abre añade una entrada al historial (misma URL) y al cerrarse
 * la retira. Así «atrás» en Android, o en el navegador, vuelve al estado anterior
 * —el sheet cerrado— y no a la pantalla de antes. En una TWA, sin esto, el atrás
 * saca de la app con un formulario a medio escribir.
 *
 * Las entradas se apilan: con dos sheets abiertos, cada atrás cierra el de encima.
 * Next integra `pushState` en su router (`docs/app/guides/single-page-applications`),
 * y la URL no cambia, así que nada más se entera.
 */

interface SheetAbierto {
  id: string
  cerrar: () => void
}

const abiertos: SheetAbierto[] = []
/** `history.back()` que hemos pedido nosotros: su `popstate` no es del usuario. */
let atrasPropios = 0
let escuchando = false
/** Retiradas en espera, para que cerrar y reabrir en el mismo instante no toque el historial. */
const retiradas = new Map<string, ReturnType<typeof setTimeout>>()

function alVolverAtras() {
  if (atrasPropios > 0) { atrasPropios--; return }
  abiertos.pop()?.cerrar()
}

/**
 * Registra un sheet recién abierto y devuelve la función que lo da de baja al
 * cerrarse. `cerrar` es lo que se ejecuta si el usuario vuelve atrás.
 */
export function registrarSheetAbierto(id: string, cerrar: () => void): () => void {
  const pendiente = retiradas.get(id)
  if (pendiente !== undefined) {
    // Cierre y apertura seguidos (el doble montaje de desarrollo): sigue siendo
    // la misma entrada, no se añade otra.
    clearTimeout(pendiente)
    retiradas.delete(id)
    const existente = abiertos.find(s => s.id === id)
    if (existente) existente.cerrar = cerrar
  } else {
    if (!escuchando) {
      window.addEventListener('popstate', alVolverAtras)
      escuchando = true
    }
    window.history.pushState({ farpiSheet: id }, '', window.location.href)
    abiertos.push({ id, cerrar })
  }

  return () => {
    retiradas.set(id, setTimeout(() => {
      retiradas.delete(id)
      const i = abiertos.findIndex(s => s.id === id)
      // Ya no está: lo cerró el propio botón atrás, que retiró la entrada.
      if (i === -1) return
      abiertos.splice(i, 1)
      atrasPropios++
      window.history.back()
    }, 0))
  }
}
