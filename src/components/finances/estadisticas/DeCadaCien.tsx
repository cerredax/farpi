import { formatCents } from '@/lib/finanzas'
import { useT } from '@/lib/i18n/contexto'
import type { RepartoDeLoQueEntra } from '@/lib/budgets'

/**
 * En qué se reparte **lo que entra**: los fijos, las partidas, lo demás y lo que
 * sobra.
 *
 * Es la única del panel que cambia el denominador, y ahí está su valor: el resto
 * dice cuánto sale y en qué, y ninguna contesta «¿cuánto de lo que ganamos se lo
 * lleva el alquiler?». Esa proporción no se deduce de las cifras sueltas y es la
 * que apenas cambia de un mes a otro, así que es la que dice cómo está montada
 * esta casa.
 *
 * **Cuatro segmentos con dos colores**, que son los dos que hay. Los tres de gasto
 * son el mismo `sale` con la opacidad bajando, y lo que queda es `entra`. La
 * opacidad separa por claridad y no por tono, así que aguanta en protanopía —que
 * es justo por lo que la paleta de gráficos tiene dos colores y no seis—, y de
 * todos modos el color no lleva el mensaje solo: las cuatro cifras van escritas
 * debajo con su porcentaje.
 *
 * **Un mes que se fue de las manos no se dibuja partido.** Con `queda` negativo no
 * hay proporción que repartir —lo que sale no cabe en lo que entra— así que la
 * barra se llena de gasto y el exceso se dice con palabras, que es la regla de
 * siempre en esta pantalla.
 */
export function DeCadaCien({ entrada }: { entrada: RepartoDeLoQueEntra }) {
  const t = useT().finanzas.resumen
  const { entra, gastosFijos, enPartidas, otrosGastos, queda } = entrada
  const trozos = [
    { key: 'fijos', nombre: t.gastosFijos, valor: gastosFijos, color: 'var(--color-chart-sale)', opacidad: 1 },
    { key: 'partidas', nombre: t.partidas, valor: enPartidas, color: 'var(--color-chart-sale)', opacidad: 0.7 },
    { key: 'otros', nombre: t.loDemas, valor: otrosGastos, color: 'var(--color-chart-sale)', opacidad: 0.4 },
    { key: 'queda', nombre: t.queda, valor: queda, color: 'var(--color-chart-entra)', opacidad: 1 },
  ].filter(trozo => trozo.valor > 0)

  // El ancho se reparte sobre lo que se pinta, no sobre lo que entra: en un mes
  // pasado de vueltas «queda» está fuera y los tres de gasto tienen que llenar la
  // barra igual, o quedaría un hueco que no significa nada.
  const pintado = trozos.reduce((total, trozo) => total + trozo.valor, 0) || 1

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-muted">
        {t.entran}<span className="font-bold text-ink">{formatCents(entra)}</span>
        {queda < 0
          ? <>{t.seVan.antes}<span className="font-bold text-danger-strong">{formatCents(-queda)}</span>{t.seVan.despues}</>
          : <>{t.seQueda.antes}<span className="font-bold text-ink">{t.pct(Math.round((queda / entra) * 100))}</span>{t.seQueda.despues}</>}
      </p>

      <div className="flex h-4 w-full overflow-hidden rounded-full bg-canvas" aria-hidden>
        {trozos.map(trozo => (
          <div
            key={trozo.key}
            style={{ width: `${(trozo.valor / pintado) * 100}%`, backgroundColor: trozo.color, opacity: trozo.opacidad }}
          />
        ))}
      </div>

      <ul className="space-y-1.5">
        {trozos.map(trozo => (
          <li key={trozo.key} className="flex items-baseline gap-2 text-[13px]">
            <span
              className="h-2 w-2 flex-shrink-0 self-center rounded-sm"
              style={{ backgroundColor: trozo.color, opacity: trozo.opacidad }}
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate text-muted">{trozo.nombre}</span>
            <span className="flex-shrink-0 font-bold tabular-nums text-ink">{formatCents(trozo.valor)}</span>
            <span className="w-9 flex-shrink-0 text-right tabular-nums text-muted">
              {t.pct(Math.round((trozo.valor / entra) * 100))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
