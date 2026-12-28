'use client'

import type { ReactNode } from 'react'
import { Droplet, Thermometer } from 'lucide-react'
import { useT } from '@/lib/i18n/contexto'
import {
  cuandoLlueve,
  estadoDelTiempo,
  LLUVIA_POR_HORAS,
  LLUVIA_QUE_SE_DICE,
  resumenDeLluvia,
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
    return t.etiqueta(t.estados[info.estado], dia.max, dia.min, dia.lluvia, cuandoLlueve(resumenDeLluvia(horas), t))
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
        dia.lluvia >= LLUVIA_POR_HORAS ? 'text-lluvia-strong' : 'text-muted'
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
   * Las horas de ese día, **si se tienen** (solo los cuatro primeros días): con ellas el chip dice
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
   * - `mes`: el resumen del día en la celda del mes: el dibujo y la máxima (`☀️ 22°`), y la mínima desde `xl`.
   * - `hoy`: lo corto para la tarjeta de Inicio, sin la palabra del estado, que el dibujo y el
   *   `aria-label` ya dicen, y con el porcentaje solo si merece decirse (`LLUVIA_QUE_SE_DICE`). Desde
   *   `lg`, **una línea** en grupos que saltan de línea (`🌧️ 🌡18°/14° · 💧57 % · 16–19 h`); en el móvil,
   *   **dos** —las temperaturas, más grandes, y la lluvia debajo—, sin los `·` de delante de cada grupo.
   *   Quien la usa le da el fondo (la píldora) que la hace destacar.
   * - `columna`: la cabecera compacta de cada día de la Semana en el móvil, al lado de la casilla de las
   *   tareas. **Con lluvia que merece decirse, la máxima y la lluvia con su signo** (`18° · 💧57 %`, sin dibujo:
   *   la gota ya dice el estado que importa y no cabían los dos); sin ella, el dibujo y la máxima (`☀️ 18°`).
   *   La mínima y los tramos, al tocar el día.
   */
  forma?: 'corto' | 'medio' | 'detalle' | 'mes' | 'hoy' | 'columna'
  /** La ciudad de la casa, delante de las temperaturas en `hoy` («Madrid · Máx. 18° · Mín. 14°»). */
  ciudad?: string
  /** Solo en `hoy`: una tercera línea bajo la lluvia (qué plan coincide con ella). */
  pie?: ReactNode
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
export function ChipTiempo({ dia, horas, forma = 'medio', ciudad, pie, className = '' }: ChipTiempoProps) {
  const t = useT().calendario.tiempo
  const etiquetaDe = useEtiquetaDelTiempo()
  const info = dia ? estadoDelTiempo(dia.codigo) : null
  if (!dia || !info) return null

  const estado = t.estados[info.estado]
  const etiqueta = etiquetaDe(dia, horas)!
  const lluvia = dia.lluvia !== null && dia.lluvia >= LLUVIA_QUE_SE_DICE ? t.lluvia(dia.lluvia) : null
  const resumen = resumenDeLluvia(horas)
  const cuando = cuandoLlueve(resumen, t)
  const cuandoCorto = cuandoLlueve(resumen, t, true)
  // **Con horas, el porcentaje del día se dice también el bajo** (un 3 %, un 14 %): es un día del que
  // se consulta el detalle (la vista Día y los cuatro primeros de la semana). **Salvo el 0 %**: un «0 % de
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
    : forma === 'mes' || forma === 'columna' ? 'inline-flex items-center gap-0.5 whitespace-nowrap'
    : 'inline-flex items-center gap-2'
  return (
    <span
      role="img"
      aria-label={etiqueta}
      title={etiqueta}
      data-tiempo={dia.fecha}
      className={`leading-none ${disposicion} ${className}`}
    >
      {/* En `medio` el dibujo va dentro, con las temperaturas; en `columna`, solo sin lluvia. */}
      {forma !== 'medio' && !(forma === 'columna' && lluviaCorta) && (
        <span
          aria-hidden
          className={`leading-none ${
            forma === 'corto' ? 'text-xl'
            : forma === 'hoy' ? 'text-xl lg:text-2xl'
            : forma === 'mes' || forma === 'columna' ? 'text-[12px] lg:text-sm'
            : 'text-2xl'
          }`}
        >
          {info.emoji}
        </span>
      )}

      {forma === 'hoy' ? (
        // Un punto más pequeño en el móvil (dibujo de 20 px y texto de 13). **Con palabras desde el 27-12-2026**: «Madrid · 18°/14°» y, debajo, «Lluvia posible de 16 a 19 h ·
        // hasta 57 %». Eran cifras y símbolos (`🌡18°/14° · 💧57 % · 16–19 h`) que no decían de dónde era el
        // tiempo, y el 57 % del día parecía ser el de esas tres horas. El porcentaje es ahora el más alto de las
        // horas con lluvia. Sin horas (el proveedor no las dio) queda la gota con el del día, si merece decirse.
        // **«Máx. 18° · Mín. 14°» y no «18°/14°»** (27-12-2026): con la barra no se sabía cuál era cuál. La
        // ciudad es lo que se recorta si no cabe (la entera está en el detalle); las temperaturas, nunca.
        <span aria-hidden className="flex min-w-0 flex-col gap-0.5 text-[13px] font-semibold text-ink lg:text-sm">
          <span className="flex min-w-0 items-baseline whitespace-nowrap">
            {ciudad && <span data-ciudad-del-tiempo className="min-w-0 truncate font-bold">{ciudad}</span>}
            <span data-temperaturas-de-hoy className="flex-shrink-0">
              {ciudad && '\u00a0· '}{t.maximaCorta(dia.max)} · <span className="text-muted">{t.minimaCorta(dia.min)}</span>
            </span>
          </span>
          {resumen ? (
            <span data-lluvia-de-hoy className="text-xs font-bold text-lluvia-strong lg:text-[13px]">
              <Droplet className={`${ICONO_TIEMPO} fill-current`} strokeWidth={0} />
              {resumen.tipo === 'intermitente' ? t.lluviaIntermitente : t.lluviaPosible(cuando!)}
              {/* «hasta 57 %» no se parte: un «%» solo en la línea de abajo no se entiende. */}
              {' '}<span className="whitespace-nowrap">· {t.hasta(resumen.maxima)}</span>
            </span>
          ) : lluviaCorta && (
            <span className={`whitespace-nowrap text-xs ${diaLluvioso ? 'font-bold text-lluvia-strong' : 'text-muted'}`}>
              <Droplet className={`${ICONO_TIEMPO} fill-current`} strokeWidth={0} />
              {lluviaCorta}
            </span>
          )}
          {pie}
        </span>
      ) : forma === 'detalle' ? (
        // En tres grupos que no se parten por dentro: si la línea no cabe (`Chubascos de nieve · …`
        // a 390 px), salta de grupo en vez de quedarse recortada por el borde de la tarjeta.
        <span aria-hidden className="min-w-0 text-sm font-semibold text-ink">
          <span className="whitespace-nowrap">
            {estado} · <Thermometer className={`${ICONO_TIEMPO} text-muted`} strokeWidth={2.5} />
            {dia.max}°/<span className="text-muted">{dia.min}°</span>
          </span>
          {/* `57 % de lluvia · de 16 a 19 h`: la palabra una sola vez. Y, desde el 27-12-2026, se distingue
              lo que antes no decía nada: el 0 % («sin lluvia»), que el proveedor no dé el dato («lluvia sin
              dato») y un día de lluvia que aún no entra en las horas («sin detalle por horas aún»). */}
          {/* **Con tramos, lo mismo que Inicio** (27-12-2026): «Lluvia posible de 8 a 9 y de 17 a 19 h ·
              hasta 57 %», con el porcentaje más alto de esas horas. Era «57 % de lluvia · de 16 a 19 h», que
              pegaba el porcentaje del día a un tramo. */}
          {resumen ? (
            <>
              {' '}
              <span data-lluvia-del-dia className="font-bold text-lluvia-strong">
                · <Droplet className={`${ICONO_TIEMPO} fill-current`} strokeWidth={0} />
                {resumen.tipo === 'intermitente' ? t.lluviaIntermitente : t.lluviaPosible(cuando!)}
                {' '}<span className="whitespace-nowrap">· {t.hasta(resumen.maxima)}</span>
              </span>
            </>
          ) : lluviaDelDia ? (
            <>
              {' '}
              <span className="whitespace-nowrap">
                · <Droplet className={`${ICONO_TIEMPO} fill-current ${diaLluvioso ? 'text-lluvia-strong' : 'text-muted'}`} strokeWidth={0} />
                {lluviaDelDia}
              </span>
            </>
          ) : (dia.lluvia === null || dia.lluvia === 0) && (
            <>{' '}<span data-lluvia-estado className="whitespace-nowrap text-muted">· {dia.lluvia === null ? t.lluviaSinDato : t.sinLluvia}</span></>
          )}
          {/* Solo si de verdad faltan: un día de lluvia que aún no entra en las horas (del cuarto en adelante). */}
          {!conHoras && diaLluvioso && (
            <>{' '}<span data-lluvia-estado="sin-horas" className="whitespace-nowrap text-muted">· {t.sinHorasAun}</span></>
          )}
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
            <span aria-hidden className={`text-xs ${diaLluvioso ? 'font-bold text-lluvia-strong' : 'font-semibold text-muted'}`}>
              <Droplet className={`${ICONO_TIEMPO} fill-current`} strokeWidth={0} />
              {lluviaCortaConHoras}
              {cuandoCorto && <span className="font-semibold text-muted"> · {cuandoCorto}</span>}
            </span>
          )}
        </>
      ) : forma === 'columna' ? (
        <span aria-hidden className="text-[11px] font-bold tabular-nums text-ink">
          {dia.max}°
          {lluviaCorta && (
            <span data-lluvia-columna className={diaLluvioso ? 'text-lluvia-strong' : 'text-muted'}>
              {/* Espacios finos: a 390 px la columna deja ~70 px junto a la casilla de las tareas, y con los normales la
                  lluvia la pisaba un píxel. */}
              {'\u2009·\u2009'}<Droplet className="mr-px inline-block h-2 w-2 -translate-y-px fill-current align-middle" strokeWidth={0} />
              {lluviaCorta}
            </span>
          )}
        </span>
      ) : forma === 'mes' ? (
        // **Solo la máxima por debajo de `xl`** (`22°`), y `22/14°` desde ahí, donde la celda pasa de ~140 px. En el móvil
        // llevó también la mínima (24-12-2026) y la celda, de ~51 px, se llenaba de cifras: `15/11°` asomaba por el borde
        // en la semana de Inicio (27-12-2026). La previsión entera sigue en el panel del día y en el nombre del botón.
        // **En el móvil, en gris y un punto más fino**: los puntos de lo que hay ese día son lo importante de la
        // celda. Desde `lg` sigue en tinta.
        <span aria-hidden className="text-[10px] font-semibold text-muted lg:text-[11px] lg:font-bold lg:text-ink">
          {dia.max}
          <span className="hidden text-muted xl:inline">/{dia.min}</span>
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
