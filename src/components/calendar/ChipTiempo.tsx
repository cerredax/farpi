'use client'

import { useT } from '@/lib/i18n/contexto'
import { estadoDelTiempo, LLUVIA_QUE_SE_DICE, type TiempoDelDia } from '@/lib/tiempo'

interface ChipTiempoProps {
  /** El tiempo de ese día; sin él (no hay ciudad, o el día queda fuera de la previsión) no se pinta nada. */
  dia: TiempoDelDia | undefined
  /**
   * - `corto`: el dibujo y la máxima (`☀️ 14°`), para donde no cabe más: la fecha de la
   *   agenda, que mide 44 px.
   * - `medio`: el dibujo, la máxima y la mínima (`☀️ 14°/5°`), la cabecera de cada columna de la semana.
   * - `detalle`: con palabras (`☀️ Despejado · 14°/5°`), para donde hay sitio: el panel del día.
   */
  forma?: 'corto' | 'medio' | 'detalle'
  className?: string
}

/**
 * El tiempo de un día, pequeño y que **no se puede pulsar**: informa y ya. Por eso no
 * entra en el mínimo de 44 px de los controles.
 *
 * **El dibujo nunca va solo**: el emoji no se lee igual en todos los móviles ni lo lee
 * un lector de pantalla, así que el estado, las temperaturas y la lluvia van en
 * `aria-label` y en `title` (el que se ve al dejar el ratón encima en escritorio).
 * Tampoco depende del color: es tinta de texto apagada, como una hora.
 */
export function ChipTiempo({ dia, forma = 'medio', className = '' }: ChipTiempoProps) {
  const t = useT().calendario.tiempo
  const info = dia ? estadoDelTiempo(dia.codigo) : null
  if (!dia || !info) return null

  const estado = t.estados[info.estado]
  const etiqueta = t.etiqueta(estado, dia.max, dia.min, dia.lluvia)
  const lluvia = dia.lluvia !== null && dia.lluvia >= LLUVIA_QUE_SE_DICE ? t.lluvia(dia.lluvia) : null

  return (
    <span
      role="img"
      aria-label={etiqueta}
      title={etiqueta}
      data-tiempo={dia.fecha}
      className={`inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold leading-none text-muted ${className}`}
    >
      <span aria-hidden>{info.emoji}</span>
      <span aria-hidden>
        {forma === 'detalle' && <>{estado} · </>}
        {dia.max}°{forma !== 'corto' && <>/{dia.min}°</>}
        {forma === 'detalle' && lluvia && <> · {lluvia}</>}
      </span>
    </span>
  )
}
