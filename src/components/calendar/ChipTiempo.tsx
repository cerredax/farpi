'use client'

import { useT } from '@/lib/i18n/contexto'
import {
  estadoDelTiempo,
  LLUVIA_QUE_SE_DICE,
  ventanaDeLluvia,
  type TiempoDeLaHora,
  type TiempoDelDia,
} from '@/lib/tiempo'

/**
 * Lo que dice un día con palabras (`Despejado, máxima 14°, …`), o `null` si no hay tiempo.
 * Es lo que lee un lector de pantalla y lo que sale al dejar el ratón encima. Aparte del
 * componente porque **la celda del mes lo necesita en el nombre de su botón**: dentro de un
 * botón, un hijo con `role="img"` no se lee.
 */
export function useEtiquetaDelTiempo(): (dia: TiempoDelDia | undefined, horas?: TiempoDeLaHora[]) => string | null {
  const t = useT().calendario.tiempo
  return (dia, horas) => {
    const info = dia ? estadoDelTiempo(dia.codigo) : null
    if (!dia || !info) return null
    return t.etiqueta(t.estados[info.estado], dia.max, dia.min, dia.lluvia, ventanaDeLluvia(horas))
  }
}

interface ChipTiempoProps {
  /** El tiempo de ese día; sin él (no hay ciudad, o el día queda fuera de la previsión) no se pinta nada. */
  dia: TiempoDelDia | undefined
  /**
   * Las horas de ese día, **si se tienen** (solo los tres primeros días): con ellas el chip dice
   * cuándo llueve (`Lluvia 16–19 h`) en vez del porcentaje del día entero.
   */
  horas?: TiempoDeLaHora[]
  /**
   * - `corto`: el dibujo y la máxima, uno sobre otro (`☀️` / `14°`), para donde no cabe más:
   *   la fecha de la agenda, que mide 44 px.
   * - `medio`: el dibujo, la máxima, la mínima y, si merece decirse, la lluvia, apilados:
   *   la cabecera de cada columna de la semana.
   * - `detalle`: con palabras en una línea (`☀️ Despejado · 14°/5°`), para donde hay
   *   sitio: la vista Día y el panel del día.
   * - `mes`: el resumen del día en la celda del mes: el dibujo solo en el móvil (la celda
   *   mide ~55 px) y con la máxima desde `lg`.
   * - `hoy`: una línea corta para la cabecera de Inicio (`☁️ 18°/14° · Lluvia 16–19 h`): sin
   *   la palabra del estado, que el dibujo y el `aria-label` ya dicen, para que quepa a 390 px.
   */
  forma?: 'corto' | 'medio' | 'detalle' | 'mes' | 'hoy'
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
export function ChipTiempo({ dia, horas, forma = 'medio', className = '' }: ChipTiempoProps) {
  const t = useT().calendario.tiempo
  const etiquetaDe = useEtiquetaDelTiempo()
  const info = dia ? estadoDelTiempo(dia.codigo) : null
  if (!dia || !info) return null

  const estado = t.estados[info.estado]
  const etiqueta = etiquetaDe(dia, horas)!
  const lluvia = dia.lluvia !== null && dia.lluvia >= LLUVIA_QUE_SE_DICE ? t.lluvia(dia.lluvia) : null
  const ventana = ventanaDeLluvia(horas)
  const cuandoLlueve = ventana ? t.lluviaEntre(ventana.desde, ventana.hasta) : null

  const apilado = forma === 'corto' || forma === 'medio'
  return (
    <span
      role="img"
      aria-label={etiqueta}
      title={etiqueta}
      data-tiempo={dia.fecha}
      className={`inline-flex items-center whitespace-nowrap leading-none ${
        apilado ? 'flex-col gap-1' : forma === 'mes' ? 'gap-0.5' : 'gap-2'
      } ${className}`}
    >
      <span
        aria-hidden
        className={`leading-none ${
          forma === 'corto' || forma === 'hoy' ? 'text-xl' : forma === 'mes' ? 'text-xs lg:text-base' : 'text-2xl'
        }`}
      >
        {info.emoji}
      </span>

      {forma === 'hoy' ? (
        <span aria-hidden className="text-sm font-semibold text-ink">
          {dia.max}°/<span className="text-muted">{dia.min}°</span>
          {(cuandoLlueve ?? lluvia) && <> · {cuandoLlueve ?? lluvia}</>}
        </span>
      ) : forma === 'detalle' ? (
        <span aria-hidden className="text-sm font-semibold text-ink">
          {estado} · {dia.max}°/<span className="text-muted">{dia.min}°</span>
          {/* `57 % de lluvia · 16–19 h`: la palabra una sola vez. */}
          {lluvia && <> · {lluvia}</>}
          {ventana && <> · {t.tramo(ventana.desde, ventana.hasta)}</>}
        </span>
      ) : forma === 'medio' ? (
        <>
          <span aria-hidden className="text-sm font-bold text-ink">
            {dia.max}°<span className="font-semibold text-muted">/{dia.min}°</span>
          </span>
          {(cuandoLlueve ?? lluvia) && (
            <span aria-hidden className="text-xs font-semibold text-muted">{cuandoLlueve ?? lluvia}</span>
          )}
        </>
      ) : forma === 'mes' ? (
        <span aria-hidden className="hidden text-xs font-bold text-ink lg:inline">{dia.max}°</span>
      ) : (
        <span aria-hidden className="text-xs font-bold text-ink">{dia.max}°</span>
      )}
    </span>
  )
}
