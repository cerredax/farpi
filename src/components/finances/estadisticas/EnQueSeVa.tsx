import { formatCents } from '@/lib/finanzas'
import { useT } from '@/lib/i18n/contexto'
import type { PartidaQueSePasa, TrozoDelReparto } from '@/lib/budgets'

/**
 * En qué se va el mes: **un anillo** y, debajo, una fila por concepto de más a
 * menos.
 *
 * **El anillo vuelve el 04-09-2026.** Estuvo hasta el 02-09 y se fue por dos pegas
 * reales: dos porciones parecidas eran dos arcos parecidos, y la leyenda iba aparte,
 * así que había que ir y venir entre el color y el nombre. Las dos se arreglan aquí
 * en vez de renunciar al dibujo, que es lo que contesta de un vistazo «¿esto es la
 * mitad o una esquina?»:
 *
 * - **El color va ordenado, no repartido.** Los trozos vienen de mayor a menor y el
 *   anillo los pinta con el mismo tono cada vez más claro, así que la posición en la
 *   lista y el tono son el mismo dato dicho dos veces. Dos porciones parecidas ya no
 *   se confunden: están pegadas y en dos claridades seguidas, no en dos colores que
 *   había que memorizar. Y así se respeta la paleta, que tiene dos colores de gráfico
 *   y no seis, porque la claridad se distingue en protanopía y el tono no.
 * - **No hay leyenda**: la lista de debajo lleva su cuadradito al lado del nombre y
 *   es la leyenda, con el importe y el porcentaje puestos.
 *
 * **Los gastos fijos salen aquí dentro**, uno por uno. Sin ellos el bloque decía «se
 * han ido 291,45 €» en un mes en el que se fueron 1.162,35: el alquiler, que es el
 * mayor gasto de la casa, no aparecía. Que el alquiler aplaste a la compra en el
 * dibujo no es un problema del dibujo, es el dato.
 *
 * **La variación va en su propia línea y con palabras** (04-09-2026). Estuvo un rato
 * como un «+24 %» pegado al «7 %» del peso, y era ilegible: dos cifras con el mismo
 * símbolo, juntas y significando cosas distintas. Ahora una es el porcentaje del mes
 * —a la derecha, en su columna, junto al importe— y la otra es una frase debajo del
 * nombre que dice de qué habla.
 */
export function EnQueSeVa({ reparto, sePasan = [], mesAnterior }: {
  reparto: TrozoDelReparto[]
  /**
   * Las partidas que se pasan a menudo. **Opcional desde el 14-09-2026**: el
   * mismo componente pinta el desglose del año, y ahí no pinta nada un aviso
   * sobre el mes —«se pasa 4 de 6 meses» ya es la conclusión del año entero—.
   */
  sePasan?: PartidaQueSePasa[]
  /**
   * «junio», para poder decir «24 % más que en junio» y no «que el mes pasado».
   * Sobra en el desglose del año, que no se compara con nada: allí la variación
   * viene a `null` en todos los trozos y no se escribe.
   */
  mesAnterior?: string
}) {
  const t = useT().finanzas.resumen
  const total = reparto.reduce((t, r) => t + r.total, 0)

  // El tono baja con el orden: el mayor va a plena intensidad y el último al 35 %.
  // Por debajo de ahí un arco deja de verse contra el fondo crema.
  const opacidadDe = (i: number) =>
    reparto.length === 1 ? 1 : 1 - (i / (reparto.length - 1)) * 0.65

  // Un anillo con `stroke-dasharray`: cada trozo es un arco del mismo círculo, y se
  // van encadenando con el `offset`. Es todo el dibujo, sin una línea de librería.
  //
  // Los arcos se calculan **antes** del `map` y no acumulando dentro: mutar una
  // variable de fuera durante el render es lo que caza `react-hooks/immutability`,
  // y con razón —el compilador de React puede reordenar o repetir ese recorrido—.
  const RADIO = 42
  const VUELTA = 2 * Math.PI * RADIO
  const arcos = reparto.reduce<{ arco: number; offset: number }[]>((acc, trozo) => {
    const arco = (trozo.total / total) * VUELTA
    const recorrido = acc.reduce((suma, a) => suma + a.arco, 0)
    return [...acc, { arco, offset: -recorrido }]
  }, [])

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-muted">
        {t.seHanIdo}<span className="font-bold text-ink">{formatCents(total)}</span>
      </p>

      {/* `aria-hidden`: cada trozo está escrito debajo con su nombre, su importe y su
          porcentaje, que es la regla de todos los gráficos de la app. */}
      <svg viewBox="0 0 120 120" className="mx-auto block w-40" aria-hidden>
        <g transform="rotate(-90 60 60)">
          {reparto.map((trozo, i) => (
            <circle
              key={trozo.key}
              cx="60" cy="60" r={RADIO}
              fill="none"
              stroke="var(--color-chart-sale)"
              strokeOpacity={opacidadDe(i)}
              strokeWidth="16"
              strokeDasharray={`${arcos[i].arco} ${VUELTA - arcos[i].arco}`}
              strokeDashoffset={arcos[i].offset}
            />
          ))}
        </g>
      </svg>

      <ul className="space-y-2">
        {reparto.map((trozo, i) => (
          <li key={trozo.key} className="flex items-baseline gap-2 text-[13px]">
            <span
              className="h-2.5 w-2.5 flex-shrink-0 self-center rounded-sm bg-chart-sale"
              style={{ opacity: opacidadDe(i) }}
              aria-hidden
            />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-1.5">
                {trozo.emoji && <span className="flex-shrink-0" aria-hidden>{trozo.emoji}</span>}
                <span className="min-w-0 truncate text-ink">{trozo.nombre}</span>
              </span>
              {/* Con palabras y en su renglón: «+24 %» al lado de «7 %» eran dos
                  porcentajes distintos pegados, y no había forma de saber cuál era
                  cuál sin pararse a pensarlo. */}
              {trozo.variacion !== null && trozo.variacion !== 0 && (
                <span className="block text-[13px] text-muted">
                  {t.variacion(Math.abs(trozo.variacion), trozo.variacion > 0, mesAnterior ?? '')}
                </span>
              )}
            </span>
            <span className="flex-shrink-0 font-bold tabular-nums text-ink">{formatCents(trozo.total)}</span>
            <span className="w-10 flex-shrink-0 text-right tabular-nums text-muted">{t.pct(trozo.porcentaje)}</span>
          </li>
        ))}
      </ul>

      {/* Lo único de toda la pestaña que señala algo **que se puede arreglar**, y
          por eso está: no habla de este mes, habla de que el límite está mal
          puesto. Se escribe «3 de los últimos 4» y no «casi siempre» para que
          quien lo lee juzgue por su cuenta; un adverbio ahí suena a regañina. */}
      {sePasan.length > 0 && (
        <div className="space-y-1 border-t border-hairline pt-3 text-[13px] text-muted">
          {sePasan.map(p => (
            <p key={p.nombre}>
              <span className="font-semibold text-ink">{p.nombre}</span>{t.sePaso(p.veces, p.de)}
            </p>
          ))}
        </div>
      )}
    </div>
  )
}
