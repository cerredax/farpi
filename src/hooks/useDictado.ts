'use client'

import { useEffect, useRef, useState } from 'react'
import { useIsClient } from './useIsClient'
import { useIdioma } from '@/lib/i18n/contexto'

/**
 * Lo mínimo de `SpeechRecognition` que se usa: TypeScript no trae el tipo porque
 * la API sigue siendo `webkitSpeechRecognition` en Chrome y Safari.
 */
interface Reconocimiento {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}

type ConstructorDeReconocimiento = new () => Reconocimiento

function constructorDelNavegador(): ConstructorDeReconocimiento | null {
  const w = window as unknown as {
    SpeechRecognition?: ConstructorDeReconocimiento
    webkitSpeechRecognition?: ConstructorDeReconocimiento
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

function detenerSinTexto(reconocimiento: Reconocimiento | null) {
  if (!reconocimiento) return
  reconocimiento.onresult = null
  reconocimiento.onerror = null
  reconocimiento.onend = null
  try { reconocimiento.stop() } catch { /* El navegador ya lo había detenido. */ }
}

/** Por qué no se pudo dictar, en una palabra que el componente traduce a texto. */
export type ErrorDeDictado = 'permiso' | 'nada' | 'otro'

/**
 * Dictar con el micrófono, con la voz que trae el navegador.
 *
 * En Chrome el audio lo transcribe Google, no Farpi: por eso `/privacidad` lo dice
 * y por eso la cabecera `Permissions-Policy` abre el micrófono solo a la propia
 * app. Necesita conexión. Si el navegador no la trae, `soportado` es `false` y
 * quien llama no enseña el botón.
 *
 * `onTexto` recibe lo dictado cuando acaba, una sola vez: no se va escribiendo
 * mientras se habla, porque un resultado a medias que se corrige solo es peor que
 * esperar un segundo.
 */
export function useDictado(onTexto: (texto: string) => void, modo: 'frase' | 'lista' = 'frase') {
  const idioma = useIdioma()
  const cliente = useIsClient()
  const [escuchando, setEscuchando] = useState(false)
  const [error, setError] = useState<ErrorDeDictado | null>(null)
  const actual = useRef<Reconocimiento | null>(null)

  const soportado = cliente && constructorDelNavegador() !== null
  useEffect(() => () => detenerSinTexto(actual.current), [])

  function iniciar() {
    if (actual.current) return
    const Reconocedor = constructorDelNavegador()
    if (!Reconocedor) return
    setError(null)

    const r = new Reconocedor()
    let texto = ''
    r.lang = idioma === 'en' ? 'en-US' : 'es-ES'
    r.interimResults = false
    r.continuous = modo === 'lista'
    r.onresult = e => {
      // Cada evento trae de nuevo los resultados anteriores de la sesión.
      texto = Array.from(e.results, res => res[0]?.transcript.trim())
        .filter(Boolean).join(modo === 'lista' ? '\n' : ' ')
    }
    r.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setError('permiso')
      else if (e.error === 'no-speech') setError('nada')
      else if (e.error !== 'aborted') setError('otro')
    }
    r.onend = () => {
      setEscuchando(false)
      actual.current = null
      if (texto) onTexto(texto)
    }
    actual.current = r
    setEscuchando(true)
    try {
      r.start()
    } catch {
      actual.current = null
      setEscuchando(false)
      setError('otro')
    }
  }

  function parar() {
    actual.current?.stop()
  }

  function cancelar() {
    detenerSinTexto(actual.current)
    actual.current = null
    setEscuchando(false)
    setError(null)
  }

  return { soportado, escuchando, error, iniciar, parar, cancelar }
}
