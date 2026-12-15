import { formatCents } from '@/lib/finanzas'
import { useT } from '@/lib/i18n/contexto'

/**
 * Lo que llevas gastado, día a día, contra lo que sueles llevar.
 *
 * **Es el bloque que contesta la pregunta de mitad de mes** —«¿voy bien o voy
 * rápido?»— y hasta el 04-09-2026 no la contestaba nadie: «Este mes» dice cuánto
 * queda, que es un saldo, no un ritmo. Un saldo bueno el día 5 y el mismo saldo el
 * día 25 son dos meses distintos.
 *
 * **Dos líneas y no una.** Una sola dice cuánto llevas y no dice lo único que
 * importa, que es si eso es mucho para esta casa. La de este mes se corta en hoy
 * —dibujarla hasta fin de mes la dejaría plana y parecería que se ha dejado de
 * gastar—; la habitual sigue hasta el final, porque es a donde se va a llegar.
 *
 * El ritmo va en gris y punteado a propósito: **no es un dato del mes**, es una
 * referencia. Con los dos trazos del mismo peso, el ojo no sabe cuál mirar.
 *
 * `aria-hidden` y la frase encima con las dos cifras exactas, como el resto de los
 * gráficos de la app: el dibujo dice la forma y el texto dice el número.
 */
export function RitmoDelMes({ acumulado, ritmo, diaDeHoy }: {
  acumulado: number[]
  ritmo: number[]
  diaDeHoy: number
}) {
  const t = useT().finanzas.resumen
  const dias = acumulado.length
  const hasta = Math.min(diaDeHoy, dias)
  const llevas = acumulado[hasta - 1] ?? 0
  const sueles = ritmo[hasta - 1] ?? 0

  const ANCHO = 300
  const ALTO = 96
  // La escala la manda el mayor de los dos al acabar el mes, no el de hoy: si se
  // reescalara cada día, la línea de este mes tocaría siempre el techo y las dos
  // parecerían iguales pase lo que pase.
  const tope = Math.max(acumulado[dias - 1], ritmo[Math.min(dias, ritmo.length) - 1], 1)
  const x = (dia: number) => ((dia - 1) / (dias - 1)) * ANCHO
  const y = (valor: number) => ALTO - (valor / tope) * ALTO

  const trazo = (valores: number[], hastaDia: number) =>
    valores.slice(0, hastaDia).map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i + 1).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-muted">
        {t.aDia(hasta)}<span className="font-bold text-ink">{formatCents(llevas)}</span>.
        {' '}{t.aEstasAlturas(formatCents(sueles))}
      </p>

      <svg viewBox={`0 0 ${ANCHO} ${ALTO + 16}`} className="w-full" aria-hidden>
        {/* Lo habitual, por detrás: es el suelo contra el que se lee la otra. */}
        <path
          d={trazo(ritmo, dias)}
          fill="none"
          stroke="var(--color-line-strong)"
          strokeWidth="2"
          strokeDasharray="4 3"
          strokeLinecap="round"
        />
        <path
          d={trazo(acumulado, hasta)}
          fill="none"
          stroke="var(--color-chart-sale)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* El punto de hoy: sin él, la línea cortada parece un dibujo a medias. */}
        <circle cx={x(hasta)} cy={y(llevas)} r="3.5" fill="var(--color-chart-sale)" />

        <text x="0" y={ALTO + 13} fontSize="9" fontWeight="600" fill="var(--color-faint)">1</text>
        <text x={ANCHO} y={ALTO + 13} textAnchor="end" fontSize="9" fontWeight="600" fill="var(--color-faint)">
          {dias}
        </text>
      </svg>

      {/* Leyenda escrita: son dos series y aquí el color **sí** las distingue, así
          que hay que decir cuál es cuál con palabras. Es la excepción que confirma
          la regla del resto de gráficos, donde no hay leyenda porque no hay dos
          cosas que separar. */}
      <div className="flex justify-center gap-4 text-[13px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-chart-sale" aria-hidden />
          {t.esteMes}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-line-strong" aria-hidden />
          {t.loDeSiempre}
        </span>
      </div>
    </div>
  )
}
