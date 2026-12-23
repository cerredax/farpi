'use client'

import { Loader2, Mic, Square } from 'lucide-react'
import type { useDictado } from '@/hooks/useDictado'
import { useT } from '@/lib/i18n/contexto'

type Dictado = ReturnType<typeof useDictado>

/** Lo que dice el botón a quien no lo ve (lector de pantalla): el momento en que está. */
function nombreDeFase(fase: Dictado['fase'], t: ReturnType<typeof useT>['comun']['dictado']): string {
  switch (fase) {
    case 'abriendo': return t.preparando
    case 'escuchando': return t.habla
    case 'oyendo': return t.teOigo
    case 'procesando': return t.procesando
    default: return t.dictar
  }
}

interface BotonMicrofonoProps {
  dictado: Dictado
  disabled?: boolean
  /**
   * `icono` es el cuadrado de 44 px que cabe junto a un campo; `grande` es el micro
   * redondo y solo, para un sheet cuyo único contenido es dictar.
   */
  variante?: 'icono' | 'grande'
}

/**
 * El botón de dictar: un micro, sin texto. **Sin soporte no se pinta**: un botón que
 * no puede hacer nada es peor que no tenerlo, y Safari de iPhone no siempre trae
 * reconocimiento de voz.
 *
 * El momento se ve en el propio icono y no con palabras: micro en reposo; en rojo,
 * con un punto que late y un cuadrado de «parar» mientras graba; spinner mientras el
 * micrófono se abre (hablar ahí pierde el principio) y mientras se procesa.
 */
export function BotonMicrofono({ dictado, variante = 'icono', disabled }: BotonMicrofonoProps) {
  const t = useT().comun.dictado
  if (!dictado.soportado) return null

  const { fase } = dictado
  const grabando = fase === 'escuchando' || fase === 'oyendo'
  const esperando = fase === 'abriendo' || fase === 'procesando'
  const grande = variante === 'grande'
  const tamano = grande ? 26 : 18
  const icono = esperando
    ? <Loader2 size={tamano} strokeWidth={2.2} className="animate-spin" aria-hidden />
    : grabando
      ? <Square size={grande ? 20 : 15} strokeWidth={2.2} fill="currentColor" aria-hidden />
      : <Mic size={tamano} strokeWidth={2.2} aria-hidden />

  // Abriendo todavía no hay nada que terminar: tocar ahí es arrepentirse.
  const alTocar = grabando ? dictado.parar : fase === 'abriendo' ? dictado.cancelar : dictado.iniciar
  const color = grabando
    ? 'border-danger-strong bg-danger-soft text-danger-strong'
    : 'border-line bg-canvas text-ink hover:bg-surface'

  return (
    <button
      type="button"
      disabled={disabled || fase === 'procesando'}
      onClick={alTocar}
      aria-pressed={grabando}
      aria-label={nombreDeFase(fase, t)}
      className={`relative flex flex-shrink-0 items-center justify-center border transition-colors ${color} ${
        grande ? 'mx-auto h-16 w-16 rounded-full' : 'h-11 w-11 rounded-xl'
      }`}
    >
      {icono}
      {/* Un punto que late mientras graba: de lejos, y sin leer, se ve que está abierto. */}
      {grabando && (
        <span
          aria-hidden
          className={`absolute h-2 w-2 animate-pulse rounded-full bg-danger-strong ${
            grande ? 'right-3 top-3' : 'right-1.5 top-1.5'
          }`}
        />
      )}
    </button>
  )
}

/** Por qué no se pudo dictar, o nada si todo fue bien. */
export function ErrorDeDictado({ dictado }: { dictado: Dictado }) {
  const t = useT().comun.dictado
  if (!dictado.error) return null
  return (
    <p className="text-xs font-medium text-danger-strong">
      {dictado.error === 'permiso' ? t.permiso : dictado.error === 'nada' ? t.nada : t.otro}
    </p>
  )
}
