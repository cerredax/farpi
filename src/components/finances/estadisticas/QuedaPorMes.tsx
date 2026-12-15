import { format, parseISO } from 'date-fns'
import { mesCorto, type MesDeLaSerie } from '@/lib/budgets'
import { formatCents, formatCentsCorto } from '@/lib/finanzas'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { capitalize } from '@/lib/text'

/**
 * Un importe en euros enteros, para las etiquetas que van **dentro** del dibujo.
 *
 * A 9 px, «1.234,56 €» mide más que la columna de un mes y se mete en la del
 * vecino. Redondear al euro deja «1.235 €», que cabe y que como referencia de
 * escala dice lo mismo. Los importes exactos están en la tabla de debajo, que es
 * donde se leen de verdad.
 */
function enEuros(centimos: number): string {
  return formatCentsCorto(Math.round(centimos / 100) * 100)
}

/**
 * Una barra por mes: **lo que quedó**, hacia arriba si sobró y hacia abajo si no.
 *
 * **Eran entra y sale hasta el 03-09-2026**, dos barras por mes con su leyenda.
 * Dos series para contestar una pregunta de una sola cifra: seis meses en los
 * 318 px que caben a 390 px daban doce barras, y comparar agosto con junio
 * obligaba a mirar cuatro y restar de cabeza. Entra y sale siguen estando,
 * escritos y exactos, en la tabla de debajo, que es donde se leen.
 *
 * Con una sola serie **no hay leyenda**: no hay dos cosas que distinguir. Lo que
 * lleva el mensaje es la posición respecto al cero, y el tono solo acompaña —el
 * verde y el salmón de marca no se distinguen en protanopía (ΔE 2,3), por eso
 * nunca se les pide que distingan nada—.
 *
 * Se etiqueta **el mes más grande** y, si es otro, el que se está mirando. Un
 * número sobre cada barra es ruido y no se lee a 9 px; sin ninguno, no hay escala
 * contra la que medir el resto.
 *
 * El SVG va `aria-hidden` y debajo hay una tabla de verdad, plegada. Es la misma
 * regla de siempre: el dibujo acompaña, los números están escritos.
 */
/**
 * Cada mes, en **tres cifras**: lo que entró, lo que salió y lo que quedó.
 *
 * Ha ido y vuelto, y las dos veces por un motivo distinto. Eran dos barras hasta el
 * 03-09-2026 y se quedaron en una —lo que quedó— porque seis meses en los 318 px de
 * un móvil daban doce barras y comparar agosto con junio obligaba a mirar cuatro y
 * restar de cabeza. **Vuelven las dos el 04-09-2026**, pedidas, y la pega de
 * entonces se arregla en vez de repetirse: lo que quedó **ya no hay que restarlo**,
 * va escrito encima de cada par. Así el dibujo compara los tamaños y el número da la
 * conclusión, que es el reparto de siempre en esta pantalla.
 *
 * Las dos barras van **juntas y hacia arriba**, no una arriba y otra abajo del cero.
 * Divergentes se comparaban bien contra el cero y mal entre sí, que es justo lo que
 * se quiere ver aquí: si la verde le saca mucho a la salmón, ese mes fue bueno.
 *
 * **Y lo que quedó se dibuja además de escribirse** (14-09-2026, pedido): una línea
 * en tinta con un punto por mes, sobre las barras. Lo que aporta es la **forma**:
 * tres meses cuesta abajo se ven de un vistazo y leyendo cuatro cifras, no. La
 * cifra sigue escrita encima porque leerla de un punto obligaría a estimarla contra
 * una escala que este gráfico no tiene.
 *
 * En tinta y no en un tercer color de gráfico: `entra` y `sale` están a **ΔE 3,8 en
 * protanopía** (medido, no estimado), así que meter un tercer tono entre esos dos
 * sería añadir otra confusión. La tinta separa de las dos por encima de ΔE 28, y
 * además es **otro tipo de marca** —una línea con puntos entre rectángulos
 * rellenos—, que se distingue sin mirar el color.
 *
 * Si algún mes se fue en rojo, el dibujo abre **sótano** por debajo del cero y
 * aparece la línea del cero. Sin ningún mes negativo eso vale cero y el gráfico
 * queda exactamente como estaba: no se pinta una raya bajo las barras que no diría
 * nada.
 *
 * **Lleva leyenda**, y es de los dos únicos gráficos de la app que la lleva —el otro
 * es el ritmo del mes—: son tres series y a dos de ellas solo las separa el color,
 * así que hay que decir cuál es cuál. Los demás no la tienen porque no hay nada que
 * separar.
 *
 * `aria-hidden` y la tabla de verdad debajo, plegada, con los tres números exactos
 * de cada mes. Es la regla de siempre: el dibujo acompaña, los números se escriben.
 */
export function QuedaPorMes({ serie, mes, numerosAbiertos, onNumerosAbiertos }: {
  serie: MesDeLaSerie[]
  mes: string
  numerosAbiertos: boolean
  onNumerosAbiertos: (abiertos: boolean) => void
}) {
  const t = useT().finanzas
  const locale = localeDeFechas(useIdioma())
  // La escala la manda lo que más se mueve en cualquiera de las tres series.
  const tope = Math.max(...serie.flatMap(m => [m.entra, m.sale, m.queda]), 1)
  /**
   * Y el suelo lo manda el peor mes, si es que alguno se fue en rojo. Sin ningún
   * mes en negativo esto vale cero y el dibujo sale exactamente como salía: la
   * línea del cero coincide con la base de las barras y no se pinta nada nuevo.
   */
  const fondo = Math.min(0, ...serie.map(m => m.queda))
  // La columna se estira para llenar la tarjeta —318 px es lo que queda dentro a
  // 390 px— y se para en 72: con cuatro meses, barras estrechas dejaban el dibujo
  // encogido en el centro de un blanco enorme.
  const ANCHO_MES = Math.min(72, Math.floor(318 / serie.length))
  /** Las dos barras del mes, juntas y con un pelo de aire entre ellas. */
  const ANCHO_BARRA = Math.min(14, Math.floor((ANCHO_MES - 14) / 2))
  const ALTO = 88
  /** Hueco arriba para la cifra de lo que quedó, que va escrita sobre cada mes. */
  const AIRE = 16
  const ancho = serie.length * ANCHO_MES
  /** Lo que hay que reservar por debajo del cero para el mes que se fue en rojo. */
  const SOTANO = fondo < 0 ? Math.round((-fondo / tope) * ALTO) : 0
  const alto = ALTO + AIRE + SOTANO
  /** La `y` del cero. Con todos los meses en positivo es la base del dibujo. */
  const suelo = AIRE + ALTO

  const alturaDe = (v: number) => Math.max(2, Math.round((v / tope) * ALTO))
  /** La `y` de un importe cualquiera, que para `queda` puede quedar bajo el cero. */
  const yDe = (v: number) => suelo - Math.round((v / tope) * ALTO)
  const iMirado = serie.findIndex(m => m.mes === mes)
  const centroDe = (i: number) => i * ANCHO_MES + ANCHO_MES / 2

  return (
    <>
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${ancho} ${alto}`}
          width={ancho}
          height={alto}
          className="mx-auto block"
          aria-hidden
        >
          {/* El mes que se está mirando en «Este mes», señalado por detrás: en una
              fila de barras iguales, encontrar cuál es septiembre era una búsqueda. */}
          {iMirado >= 0 && (
            <rect
              x={iMirado * ANCHO_MES + 2} y="0" width={ANCHO_MES - 4} height={alto}
              rx="8" fill="var(--color-canvas)"
            />
          )}

          {/* La línea del cero, y solo cuando hace falta: con todos los meses en
              positivo cae justo en la base de las barras y sería una raya bajo el
              dibujo que no dice nada. */}
          {SOTANO > 0 && (
            <line
              x1="0" y1={suelo} x2={ancho} y2={suelo}
              stroke="var(--color-line-strong)" strokeWidth="1"
            />
          )}

          {serie.map(m => {
            const centro = centroDe(serie.indexOf(m))
            const hEntra = alturaDe(m.entra)
            const hSale = alturaDe(m.sale)
            return (
              <g key={m.mes}>
                {/* Los `var()` van escritos enteros y no armados con una plantilla:
                    Tailwind v4 solo emite las variables del tema que encuentra
                    **literales**, así que partir el nombre las deja fuera del CSS y
                    el `fill` cae en negro. Pasó aquí el 03-09-2026. */}
                <rect
                  x={centro - ANCHO_BARRA - 1} y={suelo - hEntra}
                  width={ANCHO_BARRA} height={hEntra}
                  rx="3" fill="var(--color-chart-entra)"
                />
                <rect
                  x={centro + 1} y={suelo - hSale}
                  width={ANCHO_BARRA} height={hSale}
                  rx="3" fill="var(--color-chart-sale)"
                />
                {/* Y lo que quedó, escrito encima de su par de barras. Se escribe
                    **además** de dibujarse: es la cifra que se viene a buscar, y
                    leerla en un punto de una línea obliga a estimar contra una
                    escala que este gráfico no tiene. */}
                <text
                  x={centro} y="11" textAnchor="middle"
                  fontSize="10" fontWeight="700"
                  fill={m.queda < 0 ? 'var(--color-danger-strong)' : 'var(--color-muted)'}
                >
                  {enEuros(m.queda)}
                </text>
              </g>
            )
          })}

          {/* **Lo que quedó, dibujado** (14-09-2026, pedido). Hasta ese día solo
              estaba escrito, con el argumento de que es la resta de las dos barras
              y no cabía una tercera. Cabe, pero no como barra: como **línea**, que
              es lo que hace que se vea la forma del año —tres meses cuesta abajo se
              ven de un vistazo y leyendo cuatro cifras no—.

              Va en tinta y no en un tercer color de gráfico, y es a propósito.
              `chart-entra` y `chart-sale` ya ocupan los dos tonos del gráfico
              (azul y naranja desde el 28-09-2026): meter un tercero entre esos dos
              sería añadir otra confusión. La tinta separa de las dos con ΔE 28 largos, y
              además **no es del mismo tipo de marca**: una línea con puntos entre
              barras rellenas se distingue sin mirar el color.

              Se dibuja sobre las barras, después del `map`, para que la línea no
              quede partida por detrás de cada rectángulo. */}
          <polyline
            points={serie.map((m, i) => `${centroDe(i)},${yDe(m.queda)}`).join(' ')}
            fill="none"
            stroke="var(--color-ink)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {serie.map((m, i) => (
            // El aro del color de la tarjeta separa el punto de la barra que tiene
            // debajo: sin él, un punto oscuro sobre la barra verde se lee como una
            // muesca de la barra y no como otra serie.
            <circle
              key={m.mes}
              cx={centroDe(i)} cy={yDe(m.queda)} r="3.5"
              fill="var(--color-ink)"
              stroke="var(--color-farpi-white)" strokeWidth="2"
            />
          ))}
        </svg>

        <div className="mx-auto flex" style={{ width: ancho }}>
          {serie.map(m => (
            <div key={m.mes} className="text-center" style={{ width: ANCHO_MES }}>
              <p className={`text-[13px] ${m.mes === mes ? 'font-bold text-ink' : 'font-semibold text-muted'}`}>
                {mesCorto(m.mes, locale)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Con tres series **sí** hace falta leyenda: son tres cosas distintas y dos
          de ellas solo las separa el color. El resto de gráficos de la app no la
          lleva porque no tiene nada que separar.

          Las muestras son de la forma de su marca —cuadrado para las barras, una
          rayita con su punto para la línea—, que es lo que la hace encontrable sin
          depender del tono. El texto va en `muted` y no en el color de su serie:
          el color lo lleva la muestra de al lado. */}
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-[13px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-chart-entra" aria-hidden />
          {t.resumen.entra}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-chart-sale" aria-hidden />
          {t.resumen.sale}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="relative flex h-2.5 w-4 items-center" aria-hidden>
            <span className="h-0.5 w-full rounded-full bg-ink" />
            <span className="absolute left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-ink" />
          </span>
          {t.resumen.queda}
        </span>
      </div>

      <details
        className="mt-3"
        open={numerosAbiertos}
        onToggle={e => onNumerosAbiertos(e.currentTarget.open)}
      >
        <summary className="cursor-pointer list-none text-center text-[13px] text-primary-strong">
          {t.resumen.verNumeros}
        </summary>
        <table className="mt-2 w-full text-[13px]">
          <thead>
            <tr className="text-muted">
              <th scope="col" className="py-1 text-left font-semibold">{t.resumen.mes}</th>
              <th scope="col" className="py-1 text-right font-semibold">{t.resumen.entra}</th>
              <th scope="col" className="py-1 text-right font-semibold">{t.resumen.sale}</th>
              <th scope="col" className="py-1 text-right font-semibold">{t.resumen.queda}</th>
            </tr>
          </thead>
          <tbody>
            {serie.map(m => (
              <tr key={m.mes} className="border-t border-hairline">
                <th scope="row" className="py-1 text-left font-normal text-muted">
                  {capitalize(format(parseISO(`${m.mes}-01`), t.fechas.mes, { locale }))}
                </th>
                <td className="py-1 text-right tabular-nums text-ink">{formatCents(m.entra)}</td>
                <td className="py-1 text-right tabular-nums text-ink">{formatCents(-m.sale)}</td>
                <td className={`py-1 text-right font-semibold tabular-nums ${m.queda < 0 ? 'text-danger-strong' : 'text-ink'}`}>
                  {formatCents(m.queda)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}
