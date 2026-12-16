import { useState } from 'react'

/**
 * Gestiona el patrón "doble clic para confirmar".
 * El primer `requestConfirm` pone `confirming` a true; el segundo ejecuta la acción.
 *
 * El estado vive con el componente que lo usa: en un sheet, al cerrarlo se lleva la
 * confirmación consigo. Una fila que no se cierra necesitaría desarmarse sola; hoy
 * ninguna lo usa (borrar una tarea o un ítem es un toque con «Deshacer»).
 */
export function useConfirmAction() {
  const [confirming, setConfirming] = useState(false)

  function requestConfirm(action: () => void): void {
    if (!confirming) {
      setConfirming(true)
      return
    }
    action()
    setConfirming(false)
  }

  function resetConfirm(): void {
    setConfirming(false)
  }

  return { confirming, requestConfirm, resetConfirm }
}
