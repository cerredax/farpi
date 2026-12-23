'use client'

import { useT } from '@/lib/i18n/contexto'
import { estadoDelTiempo, LLUVIA_QUE_SE_DICE, type TiempoDelDia } from '@/lib/tiempo'

interface ChipTiempoProps {
  /** El tiempo de ese día; sin él (no hay ciudad, o el día queda fuera de la previsión) no se pinta nada. */
  dia: TiempoDelDia | undefined
  /**
   * - `corto`: el dibujo y la máxima, uno sobre otro (`☀️` / `14°`), para donde no cabe más:
   *   la fecha de la agenda, que mide 44 px.
   * - `medio`: el dibujo, la máxima, la mínima y, si merece decirse, la lluvia, apilados:
   *   la cabecera de cada columna de la semana.
   * - `detalle`: con palabras en una línea (`☀️ Despejado · 14°/5°`), para donde hay
   *   sitio: la vista Día y el panel del día.
   */
  forma?: 'corto' | 'medio' | 'detalle'
  className?: string
}

/**
 * El tiempo de un día, **que se lea de un vistazo** y que **no se puede pulsar**: informa y
 * ya. Por eso no entra en el mínimo de 44 px de los controles.
 *
 * El dibujo mide 20–24 px y las temperaturas van en tinta, no en gris apagado: se
 * consulta de pasada, con el móvil a un brazo, y a 11 px en gris no se veía. La mínima sí
 * va más suave que la máxima, que es la que decide qué ponerse.
 *
 * **El dibujo nunca va solo**: el emoji no se lee igual en todos los móviles ni lo lee
 * un lector de pantalla, así que el estado, las temperaturas y la lluvia van en
 * `aria-label` y en `title` (el que se ve al dejar el ratón encima en escritorio).
 * Tampoco depende del color: es tinta de texto, como una hora.
 */
export function ChipTiempo({ dia, forma = 'medio', className = '' }: ChipTiempoProps) {
  const t = useT().calendario.tiempo
  const info = dia ? estadoDelTiempo(dia.codigo) : null
  if (!dia || !info) return null

  const estado = t.estados[info.estado]
  const etiqueta = t.etiqueta(estado, dia.max, dia.min, dia.lluvia)
  const lluvia = dia.lluvia !== null && dia.lluvia >= LLUVIA_QUE_SE_DICE ? t.lluvia(dia.lluvia) : null

  const apilado = forma !== 'detalle'
  return (
    <span
      role="img"
      aria-label={etiqueta}
      title={etiqueta}
      data-tiempo={dia.fecha}
      className={`inline-flex items-center whitespace-nowrap leading-none ${
        apilado ? 'flex-col gap-1' : 'gap-2'
      } ${className}`}
    >
      <span aria-hidden className={`leading-none ${forma === 'corto' ? 'text-xl' : 'text-2xl'}`}>{info.emoji}</span>

      {forma === 'detalle' ? (
        <span aria-hidden className="text-sm font-semibold text-ink">
          {estado} · {dia.max}°/<span className="text-muted">{dia.min}°</span>
          {lluvia && <> · {lluvia}</>}
        </span>
      ) : forma === 'medio' ? (
        <>
          <span aria-hidden className="text-sm font-bold text-ink">
            {dia.max}°<span className="font-semibold text-muted">/{dia.min}°</span>
          </span>
          {lluvia && <span aria-hidden className="text-xs font-semibold text-muted">{lluvia}</span>}
        </>
      ) : (
        <span aria-hidden className="text-xs font-bold text-ink">{dia.max}°</span>
      )}
    </span>
  )
}
