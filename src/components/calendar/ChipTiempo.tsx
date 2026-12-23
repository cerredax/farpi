'use client'

import { Droplet, Thermometer } from 'lucide-react'
import { useT } from '@/lib/i18n/contexto'
import {
  estadoDelTiempo,
  LLUVIA_POR_HORAS,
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

/**
 * El icono que va delante de la temperatura y de la lluvia donde hay sitio con palabras (Semana y
 * la línea de Día): 12 px, en línea con el texto y un pelo por encima de su base. En las horas de
 * Día y en el mes la lluvia lleva solo la gota, y la temperatura nada: el `°` ya la identifica y
 * no queda ancho.
 */
const ICONO_TIEMPO = 'mr-0.5 inline-block h-3 w-3 -translate-y-px align-middle'

/**
 * **La lluvia del día en la celda del mes**: una gota y el porcentaje, solo si merece decirse
 * (`LLUVIA_QUE_SE_DICE`; por debajo es ruido). Va aparte del chip, también **fuera del flujo**,
 * porque no cabe dentro: la celda mide ~51 px en el móvil y ~109 en escritorio, y el número del día
 * va en medio. En el móvil ocupa la esquina de arriba a la derecha, **en la fila del dibujo** (que va
 * a la izquierda) y por encima de las cifras, sin el `%` (la gota ya dice qué es el número) y un poco
 * más pequeña; en escritorio va bajo la máxima, con el signo.
 * No dice nada a un lector de pantalla: el botón de la celda ya lleva el porcentaje en su nombre.
 */
export function LluviaDelDia({ dia, className = '' }: { dia: TiempoDelDia | undefined; className?: string }) {
  if (!dia || dia.lluvia === null || dia.lluvia < LLUVIA_QUE_SE_DICE) return null
  return (
    <span
      aria-hidden
      data-lluvia-dia={dia.fecha}
      className={`inline-flex items-center gap-px whitespace-nowrap text-[9px] font-bold leading-none lg:gap-0.5 lg:text-[10px] ${
        dia.lluvia >= LLUVIA_POR_HORAS ? 'text-primary-strong' : 'text-muted'
      } ${className}`}
    >
      <Droplet className="h-1.5 w-1.5 fill-current lg:h-2 lg:w-2" strokeWidth={0} />
      {dia.lluvia}
      <span className="hidden lg:inline">%</span>
    </span>
  )
}

interface ChipTiempoProps {
  /** El tiempo de ese día; sin él (no hay ciudad, o el día queda fuera de la previsión) no se pinta nada. */
  dia: TiempoDelDia | undefined
  /**
   * Las horas de ese día, **si se tienen** (solo los tres primeros días): con ellas el chip dice
   * siempre el porcentaje del día (también el bajo) y, si llueve, de cuándo a cuándo (`16–19 h`).
   */
  horas?: TiempoDeLaHora[]
  /**
   * - `corto`: el dibujo y la máxima, uno sobre otro (`☀️` / `14°`), para donde no cabe más:
   *   la fecha de la agenda, que mide 44 px.
   * - `medio`: el dibujo, la máxima, la mínima y, si merece decirse, la lluvia (y su tramo de
   *   horas, si se tienen), apilados: la cabecera de cada columna de la semana.
   * - `detalle`: con palabras en una línea (`☀️ Despejado · 14°/5°`), para donde hay
   *   sitio: la vista Día y el panel del día.
   * - `mes`: el resumen del día en la celda del mes: el dibujo solo en el móvil (la celda
   *   mide ~55 px) y con la máxima desde `lg`.
   * - `hoy`: una línea corta bajo el saludo de Inicio (`🌧️ 🌡18°/14° · 💧57 % · de 16 a 19 h`): sin
   *   la palabra del estado, que el dibujo y el `aria-label` ya dicen, y con el porcentaje solo si
   *   merece decirse (`LLUVIA_QUE_SE_DICE`). En grupos que saltan de línea, como `detalle`.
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
  // **Con horas, el porcentaje del día se dice siempre**, también el bajo: es un día del que se
  // consulta el detalle (la vista Día y los tres primeros de la semana), y ahí un «0 % de lluvia»
  // es una respuesta, no ruido. Sin horas se queda lo de siempre: solo desde `LLUVIA_QUE_SE_DICE`.
  const conHoras = (horas?.length ?? 0) > 0
  const lluviaDelDia = conHoras && dia.lluvia !== null ? t.lluvia(dia.lluvia) : lluvia
  const diaLluvioso = dia.lluvia !== null && dia.lluvia >= LLUVIA_POR_HORAS
  // Para Inicio, donde el sitio es lo que falta: solo el número y el signo (la gota dice de qué es).
  const lluviaCorta = dia.lluvia !== null && dia.lluvia >= LLUVIA_QUE_SE_DICE ? `${dia.lluvia} %` : null

  const apilado = forma === 'corto' || forma === 'medio'
  return (
    <span
      role="img"
      aria-label={etiqueta}
      title={etiqueta}
      data-tiempo={dia.fecha}
      className={`inline-flex items-center leading-none ${forma === 'detalle' || forma === 'hoy' ? '' : 'whitespace-nowrap'} ${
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
        // En grupos que no se parten por dentro, como la línea de Día: si no cabe junto a la casa de
        // la tarjeta, salta de grupo en vez de meterse debajo de ella.
        <span aria-hidden className="min-w-0 text-sm font-semibold text-ink">
          <span className="whitespace-nowrap">
            <Thermometer className={`${ICONO_TIEMPO} text-muted`} strokeWidth={2.5} />
            {dia.max}°/<span className="text-muted">{dia.min}°</span>
          </span>
          {lluviaCorta && (
            <>
              {' '}
              <span className="whitespace-nowrap">
                · <Droplet className={`${ICONO_TIEMPO} fill-current ${diaLluvioso ? 'text-primary-strong' : 'text-muted'}`} strokeWidth={0} />
                {lluviaCorta}
              </span>
            </>
          )}
          {ventana && <>{' '}<span className="whitespace-nowrap">· {t.tramo(ventana.desde, ventana.hasta)}</span></>}
        </span>
      ) : forma === 'detalle' ? (
        // En tres grupos que no se parten por dentro: si la línea no cabe (`Chubascos de nieve · …`
        // a 390 px), salta de grupo en vez de quedarse recortada por el borde de la tarjeta.
        <span aria-hidden className="min-w-0 text-sm font-semibold text-ink">
          <span className="whitespace-nowrap">
            {estado} · <Thermometer className={`${ICONO_TIEMPO} text-muted`} strokeWidth={2.5} />
            {dia.max}°/<span className="text-muted">{dia.min}°</span>
          </span>
          {/* `57 % de lluvia · 16–19 h`: la palabra una sola vez. */}
          {lluviaDelDia && (
            <>
              {' '}
              <span className="whitespace-nowrap">
                · <Droplet className={`${ICONO_TIEMPO} fill-current ${diaLluvioso ? 'text-primary-strong' : 'text-muted'}`} strokeWidth={0} />
                {lluviaDelDia}
              </span>
            </>
          )}
          {ventana && <>{' '}<span className="whitespace-nowrap">· {t.tramo(ventana.desde, ventana.hasta)}</span></>}
        </span>
      ) : forma === 'medio' ? (
        <>
          <span aria-hidden className="text-sm font-bold text-ink">
            <Thermometer className={`${ICONO_TIEMPO} font-normal text-muted`} strokeWidth={2.5} />
            {dia.max}°<span className="font-semibold text-muted">/{dia.min}°</span>
          </span>
          {/* El porcentaje del día y, debajo, de cuándo a cuándo: las dos cosas, no una en vez de la otra.
              Si el día es de lluvia (como las horas del canal), el porcentaje va en negrita y de marca. */}
          {lluviaDelDia && (
            <span aria-hidden className={`text-xs ${diaLluvioso ? 'font-bold text-primary-strong' : 'font-semibold text-muted'}`}>
              <Droplet className={`${ICONO_TIEMPO} fill-current`} strokeWidth={0} />
              {lluviaDelDia}
            </span>
          )}
          {ventana && <span aria-hidden className="text-xs font-semibold text-muted">{t.tramo(ventana.desde, ventana.hasta)}</span>}
        </>
      ) : forma === 'mes' ? (
        <span aria-hidden className="hidden text-xs font-bold text-ink lg:inline">{dia.max}°</span>
      ) : (
        <span aria-hidden className="text-xs font-bold text-ink">{dia.max}°</span>
      )}
    </span>
  )
}
