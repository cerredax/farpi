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
 * va en medio. En el móvil va **junto al dibujo, formando con él una pieza centrada por encima de las
 * cifras** (la celda del mes la envuelve), sin el `%` (la gota ya dice qué es el número); en escritorio
 * va bajo la máxima, con el signo.
 * No dice nada a un lector de pantalla: el botón de la celda ya lleva el porcentaje en su nombre.
 */
export function LluviaDelDia({ dia, className = '' }: { dia: TiempoDelDia | undefined; className?: string }) {
  if (!dia || dia.lluvia === null || dia.lluvia < LLUVIA_QUE_SE_DICE) return null
  return (
    <span
      aria-hidden
      data-lluvia-dia={dia.fecha}
      className={`inline-flex items-center gap-px whitespace-nowrap text-[10px] font-bold leading-none lg:gap-0.5 ${
        dia.lluvia >= LLUVIA_POR_HORAS ? 'text-primary-strong' : 'text-muted'
      } ${className}`}
    >
      <Droplet className="h-2 w-2 fill-current" strokeWidth={0} />
      {dia.lluvia}
      <span className="hidden 2xl:inline">%</span>
    </span>
  )
}

interface ChipTiempoProps {
  /** El tiempo de ese día; sin él (no hay ciudad, o el día queda fuera de la previsión) no se pinta nada. */
  dia: TiempoDelDia | undefined
  /**
   * Las horas de ese día, **si se tienen** (solo los tres primeros días): con ellas el chip dice
   * el porcentaje del día (también el bajo, pero no el 0 %) y, si llueve, de cuándo a cuándo (`16–19 h`).
   */
  horas?: TiempoDeLaHora[]
  /**
   * - `corto`: el dibujo y las dos temperaturas, **en una sola fila** (`☀️ 18/14°`), a la derecha de la fecha
   *   de la agenda y en su misma fila.
   * - `medio`: la cabecera de cada columna de la semana. **El dibujo y las temperaturas en una
   *   fila a la izquierda** (`⛅ 🌡18°/14°`) y debajo la lluvia, **solo si la hay** (`💧57 % · 16–19 h`);
   *   el día va solo, en la fila de encima, y lo pone quien usa el chip. Apilado y centrado, como
   *   estuvo, hacía una pirámide de seis líneas de 156 px.
   * - `detalle`: con palabras en una línea (`☀️ Despejado · 14°/5°`), para donde hay
   *   sitio: la vista Día y el panel del día.
   * - `mes`: el resumen del día en la celda del mes: el dibujo solo en el móvil (la celda
   *   mide ~55 px) y con la máxima desde `lg`.
   * - `hoy`: lo corto para la tarjeta de Inicio, sin la palabra del estado, que el dibujo y el
   *   `aria-label` ya dicen, y con el porcentaje solo si merece decirse (`LLUVIA_QUE_SE_DICE`). Desde
   *   `lg`, **una línea** en grupos que saltan de línea (`🌧️ 🌡18°/14° · 💧57 % · 16–19 h`); en el móvil,
   *   **dos** —las temperaturas, más grandes, y la lluvia debajo—, sin los `·` de delante de cada grupo.
   *   Quien la usa le da el fondo (la píldora) que la hace destacar.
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
  // **Con horas, el porcentaje del día se dice también el bajo** (un 3 %, un 14 %): es un día del que
  // se consulta el detalle (la vista Día y los tres primeros de la semana). **Salvo el 0 %**: un «0 % de
  // lluvia» y su gota no dicen nada que no diga la ausencia de gota (24-12-2026). Sin horas se queda lo
  // de siempre: solo desde `LLUVIA_QUE_SE_DICE`. (A un lector de pantalla sí se le dice, en `aria-label`.)
  const conHoras = (horas?.length ?? 0) > 0
  const hayLluvia = dia.lluvia !== null && dia.lluvia > 0
  const lluviaDelDia = conHoras && hayLluvia ? t.lluvia(dia.lluvia!) : lluvia
  const diaLluvioso = dia.lluvia !== null && dia.lluvia >= LLUVIA_POR_HORAS
  // Donde el sitio es lo que falta (Inicio y la cabecera de la semana): solo el número y el signo, que la
  // gota ya dice de qué es. En Inicio solo desde `LLUVIA_QUE_SE_DICE`; en la semana, con horas, desde el 1 %.
  const lluviaCorta = dia.lluvia !== null && dia.lluvia >= LLUVIA_QUE_SE_DICE ? `${dia.lluvia} %` : null
  const lluviaCortaConHoras = conHoras && hayLluvia ? `${dia.lluvia} %` : lluviaCorta

  const disposicion =
    forma === 'corto' ? 'inline-flex items-center gap-px whitespace-nowrap'
    : forma === 'medio' ? 'flex flex-col items-start gap-0.5 whitespace-nowrap'
    : forma === 'mes' ? 'inline-flex items-center gap-0.5 whitespace-nowrap'
    : 'inline-flex items-center gap-2'
  return (
    <span
      role="img"
      aria-label={etiqueta}
      title={etiqueta}
      data-tiempo={dia.fecha}
      className={`leading-none ${disposicion} ${className}`}
    >
      {/* En `medio` el dibujo va dentro, con las temperaturas. */}
      {forma !== 'medio' && (
        <span
          aria-hidden
          className={`leading-none ${
            forma === 'corto' ? 'text-xl'
            : forma === 'hoy' ? 'text-xl lg:text-2xl'
            : forma === 'mes' ? 'text-[12px] lg:text-sm'
            : 'text-2xl'
          }`}
        >
          {info.emoji}
        </span>
      )}

      {forma === 'hoy' ? (
        // Una línea, en grupos que no se parten por dentro (`🌡18°/14° · 💧57 % · 16–19 h`), **a cualquier ancho**
        // (24-12-2026): en el móvil eran dos líneas bajo el saludo y gastaban una fila; ahora va a su lado, como en
        // escritorio. Un punto más pequeño en el móvil (dibujo de 20 px y texto de 13): con la lluvia y la ventana de
        // horas a 390 px no cabía junto a «Buenas noches» y saltaba de línea.
        <span aria-hidden className="min-w-0 text-[13px] font-semibold text-ink lg:text-sm">
          <span className="whitespace-nowrap">
            <Thermometer className={`${ICONO_TIEMPO} text-muted`} strokeWidth={2.5} />
            {dia.max}°/<span className="text-muted">{dia.min}°</span>
          </span>
          {(lluviaCorta || ventana) && (
            <span>
              {' '}
              {lluviaCorta && (
                <span className="whitespace-nowrap">
                  <span>· </span>
                  <Droplet className={`${ICONO_TIEMPO} fill-current ${diaLluvioso ? 'text-primary-strong' : 'text-muted'}`} strokeWidth={0} />
                  {lluviaCorta}
                </span>
              )}
              {ventana && (
                <>
                  {' '}
                  <span className="whitespace-nowrap">
                    <span>· </span>
                    {t.tramoCorto(ventana.desde, ventana.hasta)}
                  </span>
                </>
              )}
            </span>
          )}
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
          {/* **El dibujo, delante de las temperaturas**, en su misma fila (`⛅ 🌡18°/14°`): es el orden del canal
              de la vista Día (dibujo, temperatura, lluvia) y el de la tarjeta de Inicio. El día queda solo en la
              fila de arriba. */}
          <span aria-hidden className="flex items-center gap-0.5 text-sm font-bold text-ink">
            <span className="text-2xl leading-none">{info.emoji}</span>
            <span>
              <Thermometer className={`${ICONO_TIEMPO} font-normal text-muted`} strokeWidth={2.5} />
              {dia.max}°<span className="font-semibold text-muted">/{dia.min}°</span>
            </span>
          </span>
          {/* El porcentaje del día, **solo si lo hay** (`0 %` no sale), y, **en la misma línea**, de cuándo a
              cuándo: las dos cosas, no una en vez de la otra (`57 % · 16–19 h`; ~90 px de los ~100 que deja una
              columna de móvil). Si el día es de lluvia (como las horas del canal), va en negrita y de marca. */}
          {lluviaCortaConHoras && (
            <span aria-hidden className={`text-xs ${diaLluvioso ? 'font-bold text-primary-strong' : 'font-semibold text-muted'}`}>
              <Droplet className={`${ICONO_TIEMPO} fill-current`} strokeWidth={0} />
              {lluviaCortaConHoras}
              {ventana && <span className="font-semibold text-muted"> · {t.tramoCorto(ventana.desde, ventana.hasta)}</span>}
            </span>
          )}
        </>
      ) : forma === 'mes' ? (
        // `22/14°` en el móvil y desde `xl`; `22°` entre medias, donde la celda mide ~105 px y no cabe la mínima.
        // **En el móvil, en gris y un punto más fino** (24-12-2026): los puntos de lo que hay ese día
        // son lo importante de la celda y el tiempo, en tinta y negrita, se los comía. Desde `lg` sigue igual.
        <span aria-hidden className="text-[10px] font-semibold text-muted lg:text-[11px] lg:font-bold lg:text-ink">
          {dia.max}
          <span className="text-muted lg:hidden xl:inline">/{dia.min}</span>
          °
        </span>
      ) : (
        <span aria-hidden className="text-xs font-bold text-ink">
          {dia.max}
          <span className="text-muted">/{dia.min}</span>
          °
        </span>
      )}
    </span>
  )
}
