'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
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
  /** El micrófono ya está abierto: a partir de aquí lo que se diga se graba. */
  onaudiostart?: (() => void) | null
  onspeechstart?: (() => void) | null
  onspeechend?: (() => void) | null
  onaudioend?: (() => void) | null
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
  reconocimiento.onaudiostart = null
  reconocimiento.onspeechstart = null
  reconocimiento.onspeechend = null
  reconocimiento.onaudioend = null
  try { reconocimiento.stop() } catch { /* El navegador ya lo había detenido. */ }
}

/** Lo máximo que el micrófono puede estar abierto de una vez. Una lista de la compra cabe de sobra. */
const LIMITE_DE_ESCUCHA_MS = 60_000

/** Por qué no se pudo dictar, en una palabra que el componente traduce a texto. */
export type ErrorDeDictado = 'permiso' | 'nada' | 'otro'

/**
 * En qué momento del dictado se está, para que la pantalla lo diga:
 *
 * - `abriendo`: se pidió el micrófono y aún no graba. Hablar ahora pierde el principio.
 * - `escuchando`: graba y espera a que se hable.
 * - `oyendo`: detecta voz.
 * - `procesando`: ya no graba y el navegador está sacando el texto.
 */
export type FaseDeDictado = 'reposo' | 'abriendo' | 'escuchando' | 'oyendo' | 'procesando'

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
  const [fase, setFase] = useState<FaseDeDictado>('reposo')
  const [error, setError] = useState<ErrorDeDictado | null>(null)
  const actual = useRef<Reconocimiento | null>(null)
  // «Hay una sesión en marcha», sea cual sea la fase: lo que ya miraban quienes llaman.
  const escuchando = fase !== 'reposo'

  const soportado = cliente && constructorDelNavegador() !== null
  useEffect(() => () => detenerSinTexto(actual.current), [])

  function iniciar() {
    if (actual.current) return
    const Reconocedor = constructorDelNavegador()
    if (!Reconocedor) return
    setError(null)

    const r = new Reconocedor()
    let texto = ''
    let fallo = false
    r.lang = idioma === 'en' ? 'en-US' : 'es-ES'
    r.interimResults = false
    r.continuous = modo === 'lista'
    r.onresult = e => {
      // Cada evento trae de nuevo los resultados anteriores de la sesión.
      texto = Array.from(e.results, res => res[0]?.transcript.trim())
        .filter(Boolean).join(modo === 'lista' ? '\n' : ' ')
    }
    // El orden de los avisos del navegador no es de fiar entre navegadores, así que
    // ninguno retrocede una fase: lo que ya se está procesando no vuelve a «oyendo».
    r.onaudiostart = () => setFase(f => (f === 'abriendo' ? 'escuchando' : f))
    r.onspeechstart = () => setFase(f => (f === 'procesando' ? f : 'oyendo'))
    // En una lista, una pausa entre producto y producto no es el final: se sigue grabando.
    r.onspeechend = () => setFase(f =>
      f === 'procesando' ? f : modo === 'lista' ? 'escuchando' : 'procesando')
    r.onaudioend = () => setFase('procesando')
    r.onerror = e => {
      fallo = true
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setError('permiso')
      else if (e.error === 'no-speech') setError('nada')
      else if (e.error !== 'aborted') setError('otro')
    }
    r.onend = () => {
      setFase('reposo')
      actual.current = null
      if (texto) onTexto(texto)
      // Acabó sin texto y sin decir por qué: sin esto el botón vuelve a su sitio y
      // no pasa nada, que es justo lo que no deja saber si se oyó algo.
      else if (!fallo) setError('nada')
    }
    actual.current = r
    setFase('abriendo')
    try {
      r.start()
    } catch {
      actual.current = null
      setFase('reposo')
      setError('otro')
    }
  }

  const parar = useCallback(() => {
    const r = actual.current
    if (!r) return
    setFase('procesando')
    r.stop()
  }, [])

  // Estable a propósito: quien la llama desde un `useEffect` (cerrar un sheet) no
  // debe volver a dispararlo en cada render.
  const cancelar = useCallback(() => {
    detenerSinTexto(actual.current)
    actual.current = null
    setFase('reposo')
    setError(null)
  }, [])

  // El micrófono no se queda abierto sin que nadie lo vea: si la página pasa a segundo
  // plano se descarta lo dictado, y si alguien se olvida con él abierto, se para a
  // los 60 segundos (lo ya dicho se conserva).
  useEffect(() => {
    if (!escuchando) return
    const alOcultar = () => { if (document.hidden) cancelar() }
    document.addEventListener('visibilitychange', alOcultar)
    const limite = setTimeout(parar, LIMITE_DE_ESCUCHA_MS)
    return () => {
      document.removeEventListener('visibilitychange', alOcultar)
      clearTimeout(limite)
    }
  }, [escuchando, cancelar, parar])

  return { soportado, escuchando, fase, error, iniciar, parar, cancelar }
}
