'use client'

import { useState } from 'react'
import type { Document } from '@/types'

/**
 * Abrir el archivo de un documento en otra pestaña. Lo usan la tarjeta —donde es lo
 * primero que se hace con un papel, desde el 27-12-2026— y la ficha (`DocSheet`).
 *
 * **La pestaña se abre antes de pedir la dirección**, de forma síncrona con el toque:
 * si se abriera después del `await`, el bloqueador de ventanas la cancelaría. Si falla
 * (el dueño desconectó su Drive, el archivo ya no está, o es la demo, que no tiene
 * archivos), la pestaña se cierra y queda el mensaje para enseñarlo.
 */
export function useAbrirDocumento(onOpenFile: ((doc: Document) => Promise<string>) | undefined, mensajeSiFalla: string) {
  const [abriendo, setAbriendo] = useState(false)
  const [error, setError] = useState('')

  async function abrir(doc: Document) {
    if (!onOpenFile || abriendo) return
    const win = window.open('', '_blank')
    setAbriendo(true)
    setError('')
    try {
      const url = await onOpenFile(doc)
      if (win) win.location.href = url
      else window.location.href = url
    } catch (err) {
      win?.close()
      setError(err instanceof Error ? err.message : mensajeSiFalla)
    } finally {
      setAbriendo(false)
    }
  }

  return { abrir, abriendo, error, limpiarError: () => setError('') }
}
