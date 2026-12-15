'use client'

import { format, parseISO } from 'date-fns'
import { EmptyState } from '@/components/ui/EmptyState'
import {
  mediaQueQueda, mesVecino, type ConceptoRepetido, type CuentasDelAño,
  type MesDeLaSerie, type PlantillaDelMes,
} from '@/lib/budgets'
import { formatCents } from '@/lib/finanzas'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { DeCadaCien } from './estadisticas/DeCadaCien'
import { EnQueSeVa } from './estadisticas/EnQueSeVa'
import { QuedaPorMes } from './estadisticas/QuedaPorMes'
import { RitmoDelMes } from './estadisticas/RitmoDelMes'
import { useEstadisticas } from './estadisticas/useEstadisticas'

interface ResumenPanelProps {
  serie: MesDeLaSerie[]
  hoy: string
  mes: string
  mesActual: string
  nombreDelMes: string
  plantilla: PlantillaDelMes
  numerosAbiertos: boolean
  onNumerosAbiertos: (abiertos: boolean) => void
}

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section aria-label={titulo} className="space-y-2">
      <h2 className="px-1 text-xs font-bold uppercase tracking-widest text-muted">{titulo}</h2>
      <div className="rounded-2xl border border-surface bg-white px-4 py-4 shadow-sm">{children}</div>
    </section>
  )
}

// ─── El año ───────────────────────────────────────────────────────────────────

/**
 * Las tres cifras del año, abriendo la pestaña.
 *
 * **Es lo primero porque es lo único que no dice nadie más** (14-09-2026). El
 * resto de Finanzas contesta «¿cómo va septiembre?»: la cuenta del mes, las
 * partidas, el reparto, el ritmo. «¿Cómo va el año?» no la contestaba ninguna
 * pantalla, y es la pregunta con la que se entra en unas estadísticas.
 *
 * También arregla algo que se notaba al entrar: la pestaña abría con un gráfico.
 * Un dibujo contesta «¿cómo de distinto?» y no contesta «¿cuánto?», y lo primero
 * que se quiere de unas cuentas es el cuánto.
 *
 * **No es un gráfico y no debería serlo.** Tres totales no tienen forma que
 * enseñar: son tres números, y el dibujo de tres números son tres números.
 *
 * **Dice sobre cuántos meses está hecho.** «De media quedan 2.169 € al mes» sobre
 * cuatro meses y sobre doce no son la misma frase, y quien lo lee tiene derecho a
 * saber cuál de las dos está leyendo. Los meses de los que no consta nada no
 * entran —los tira `cuentasDelAño`—, así que la cuenta puede ser de menos meses
 * de los que han pasado, y por eso hay que decirlo.
 */
function ElAño({ cuentas }: { cuentas: CuentasDelAño }) {
  const t = useT().finanzas.resumen
  const { entra, sale, queda, meses, media } = cuentas

  return (
    <div className="space-y-3">
      {/* Las tres en fila y no una grande y dos pequeñas: las tres son la misma
          clase de dato y jerarquizarlas obligaría a elegir una, que sería «queda»
          — y «queda» sin saber cuánto entró no se puede juzgar. */}
      <div className="flex gap-2">
        {([
          { rotulo: t.haEntrado, valor: entra, clase: 'text-primary-strong' },
          { rotulo: t.haSalido, valor: -sale, clase: 'text-ink' },
          { rotulo: t.seHaQuedado, valor: queda, clase: queda < 0 ? 'text-danger-strong' : 'text-ink' },
        ]).map(c => (
          <div key={c.rotulo} className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{c.rotulo}</p>
            {/* `text-base` y no más grande: son tres cifras de hasta nueve
                caracteres («−12.345,67 €») en 358 px, y a 20 px la del medio parte
                en dos renglones. `tabular-nums` para que las tres se alineen. */}
            <p className={`truncate text-base font-extrabold tabular-nums ${c.clase}`}>
              {formatCents(c.valor)}
            </p>
          </div>
        ))}
      </div>

      <p className="border-t border-hairline pt-2.5 text-[13px] text-muted">
        {t.sobre(meses.length)}
        {meses.length > 1 && (
          <>
            {media < 0 ? t.mediaSeVan : t.mediaQuedan}
            <span className={`font-bold ${media < 0 ? 'text-danger-strong' : 'text-ink'}`}>
              {formatCents(Math.abs(media))}
            </span>
            {media < 0 ? t.mediaDeMasAlMes : t.mediaAlMes}
          </>
        )}
        .
      </p>
    </div>
  )
}

// ─── Lo que más se repite ─────────────────────────────────────────────────────

/**
 * Los conceptos del día a día que más suman en el año, con cuántas veces y cuánto
 * de media.
 *
 * **Contesta una pregunta que el desglose por partida no puede** (14-09-2026): en
 * qué se va el dinero **sin darse cuenta**. «En qué se va» dice «Compra, 1.204 €»,
 * que es una partida entera y no sorprende a nadie; esto dice «Compra semanal, 34
 * veces, 35,40 € de media», y ahí está la respuesta de por qué la compra son 1.204.
 *
 * **Ordena por dinero y no por veces**, que es lo que la separa de las sugerencias
 * de apuntar. Un café de 1,20 € tomado ochenta veces encabeza aquella lista y casi
 * cierra esta, y las dos tienen razón: allí se pregunta «¿qué escribo?» y aquí
 * «¿dónde se va?».
 *
 * **Sin gráfico, a propósito.** Es una lista ordenada de seis cosas con tres
 * números cada una: una tabla lo dice mejor que cualquier dibujo, y las barras
 * repetirían con el tamaño lo que ya dice el orden — que es el mismo argumento por
 * el que el anillo de «en qué se va» no colorea cada trozo distinto.
 */
function LoQueSeRepite({ conceptos }: { conceptos: ConceptoRepetido[] }) {
  const t = useT().finanzas.resumen
  return (
    <ul className="divide-y divide-hairline">
      {conceptos.map(c => (
        <li key={c.texto} className="flex items-baseline gap-3 py-2 first:pt-0 last:pb-0">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-ink">{c.texto}</span>
            {/* Las veces y la media, en una línea a media voz: son el porqué de la
                cifra de la derecha, no otra cifra que comparar. */}
            <span className="block text-[13px] text-muted">
              {t.veces(c.veces, formatCents(c.media))}
            </span>
          </span>
          <span className="flex-shrink-0 text-sm font-bold tabular-nums text-ink">
            {formatCents(c.total)}
          </span>
        </li>
      ))}
    </ul>
  )
}

/**
 * «Estadísticas»: cuatro preguntas sobre el dinero de la casa, cada una con su
 * cifra y su dibujo.
 *
 * **Ha tenido cuatro nombres.** «Resumen» hasta el 04-09-2026, y sobraba por dos
 * motivos: no resumía nada que no estuviera ya en «Este mes», y prometía un resumen
 * donde lo que hay son respuestas. Luego «Cómo vamos», que nombraba justo lo que
 * la pestaña contesta. Y «Evolución» el 14-09-2026, cuando se miró la barra entera
 * en vez de cada rótulo por su lado: cuatro nombres se leen como un menú y cuatro
 * formas gramaticales distintas, como cuatro ocurrencias.
 *
 * «Evolución» duró unas horas. Prometía una tendencia, y con cuatro meses de datos
 * no hay ninguna que enseñar sin mentir — es la misma razón por la que aquí dentro
 * se descartó la estacionalidad. **«Estadísticas»** no promete dirección: promete
 * cuentas hechas, que es lo que hay.
 *
 * La clave interna sigue siendo `resumen` y el archivo conserva su nombre, como
 * `CadaMesPanel`: renombrarlos no le cambia nada a nadie y rompe el historial del
 * archivo.
 *
 * **Es una pestaña y no un trozo de «Este mes»** porque la serie de varios meses no
 * cabe dentro de un mes concreto sin quedar rara, y porque «Este mes» es la pantalla
 * del uso diario —apuntar y mirar cuánto queda— y meterle cuatro gráficos delante
 * pone un scroll entero entre quien entra y lo que venía a hacer.
 *
 * **Las cuatro preguntas, y por qué esas cuatro.** El criterio no fue «qué se
 * puede dibujar» sino «qué se pregunta una casa y hoy no contesta nadie»:
 *
 * 1. *¿Voy bien este mes?* — el ritmo, contra el de siempre. Era el hueco grande:
 *    «Este mes» da un saldo, y un saldo bueno el día 5 y el mismo el día 25 son dos
 *    meses distintos. Solo sale en el mes en curso, que es cuando la pregunta
 *    tiene sentido.
 * 2. *¿Estamos ahorrando más que antes?* — la serie de lo que quedó, con la media
 *    dibujada y el mejor y el peor señalados.
 * 3. *¿En qué se va, y qué ha cambiado?* — el desglose por partida, ahora con la
 *    variación frente al mes pasado y con las partidas que se pasan a menudo.
 * 4. *¿Cómo está montada esta casa?* — en qué se reparte lo que entra. Es la única
 *    que cambia el denominador, y por eso dice algo que las otras tres no pueden.
 *
 * Se descartaron dos que parecían buenas. **El reparto por persona a lo largo del
 * tiempo**, porque en cuanto una app de casa acumula quién ha puesto más deja de
 * ser una app de casa y empieza a ser una cuenta pendiente — es la misma decisión
 * que ya impide los saldos en «Este mes». Y **la estacionalidad**, que con cuatro
 * meses de datos sería una línea entre dos puntos disfrazada de tendencia.
 *
 * **Cada bloque empieza por la frase y sigue por el dibujo.** Un gráfico contesta
 * «¿cómo de distinto?» y no contesta «¿cuánto?»; la cifra va primero porque es lo
 * primero que se quiere saber, y el dibujo detrás, a explicar la forma. Ninguno
 * lleva pie: por qué el gráfico es como es se cuenta aquí, no en la pantalla.
 *
 * Salvo el primero, todos hablan **del mes que se esté mirando en «Este mes»**, y por
 * eso lo dicen en su título: aquí no hay selector, que sería un segundo sitio donde
 * navegar meses.
 */
export function ResumenPanel({
  serie, hoy, mes, mesActual, nombreDelMes, plantilla, numerosAbiertos, onNumerosAbiertos,
}: ResumenPanelProps) {
  const { fechas, resumen: t } = useT().finanzas
  const locale = localeDeFechas(useIdioma())
  const { reparto, acumulado, ritmo, sePasan, entrada, delAño, repartoDelAño, repetidos } =
    useEstadisticas(mes, mesActual, plantilla)
  const diaDeHoy = Number(hoy.slice(8, 10))
  const mesAnterior = format(parseISO(`${mesVecino(mes, -1)}-01`), fechas.mes, { locale })
  const media = mediaQueQueda(serie)
  // El ritmo solo se enseña donde significa algo: en el mes en curso y habiendo
  // meses cerrados con los que compararse. En un mes cerrado la pregunta «¿voy
  // bien?» ya no tiene respuesta que sirva, y sin referencia una línea sola no
  // dice si vas rápido.
  const hayRitmo = mes === mesActual && ritmo.length > 0 && acumulado.length > 0

  return (
    /**
     * **De lo ancho a lo estrecho**: el año, luego los meses, luego el mes que se
     * esté mirando. Es el orden desde el 14-09-2026, cuando entraron los bloques
     * del año y la pestaña quedó alternando —año, mes, meses, mes, año, mes, año—,
     * que obliga a cambiar de escala en cada tarjeta y es lo que hace que un
     * cuadro de mandos se lea como un montón de tarjetas sueltas.
     *
     * Se paga un precio y consta: «Cómo va el mes», que es el único bloque
     * **accionable** —vas rápido, frena—, baja del primer sitio al quinto. Se
     * acepta porque solo sale en el mes en curso y porque la alternativa era que
     * el resto no se entendiera.
     */
    <div className="space-y-5">
      {/* ── El año ─────────────────────────────────────────────────────────
          Va primero y sin condición: mientras haya un mes con datos hay algo que
          decir, y si no lo hay, lo dice. Es además el único que no depende de qué
          mes se esté mirando. */}
      <Bloque titulo={t.enAnio(delAño.año)}>
        {delAño.meses.length === 0 ? (
          <EmptyState emoji="📅" title={t.sinMesCerrado} />
        ) : (
          <ElAño cuentas={delAño} />
        )}
      </Bloque>

      {/* El mismo desglose del mes pero sumando el año, reusando `EnQueSeVa` sin
          el aviso de las partidas que se pasan, que es del mes. Con un solo mes no
          se pinta: sería el bloque de abajo repetido palabra por palabra. */}
      {repartoDelAño.length > 0 && delAño.meses.length > 1 && (
        <Bloque titulo={t.enAnioEnQueSeVa(delAño.año)}>
          <EnQueSeVa reparto={repartoDelAño} />
        </Bloque>
      )}

      {/* Solo si hay algo que repetir. Es el bloque más fino —contesta «¿en qué se
          nos va sin darnos cuenta?»— y una casa que apunta poco no lo verá nunca,
          que está bien: sin conceptos repetidos no hay hábito que contar. */}
      {repetidos.length > 0 && (
        <Bloque titulo={t.enAnioSeRepite(delAño.año)}>
          <LoQueSeRepite conceptos={repetidos} />
        </Bloque>
      )}

      {/* ── Los meses ──────────────────────────────────────────────────── */}
      <Bloque titulo={t.comoVanLosMeses}>
        {serie.length === 0 ? (
          <EmptyState
            emoji="📈"
            title={t.sinMeses}
          />
        ) : (
          <div className="space-y-3">
            {/* Con un solo mes no hay media que sacar: sería el mismo número
                otra vez, dicho como si fuera una conclusión. */}
            {serie.length > 1 && (
              <p className="text-[13px] text-muted">
                {media < 0 ? t.deMediaSeVan : t.deMediaQuedan}
                <span className={`font-bold ${media < 0 ? 'text-danger-strong' : 'text-ink'}`}>
                  {formatCents(Math.abs(media))}
                </span>
                {media < 0 ? t.deMasAlMes : t.alMes}
              </p>
            )}
            <QuedaPorMes
              serie={serie}
              mes={mes}
              numerosAbiertos={numerosAbiertos}
              onNumerosAbiertos={onNumerosAbiertos}
            />
          </div>
        )}
      </Bloque>

      {/* ── El mes que se está mirando ─────────────────────────────────── */}
      {hayRitmo && (
        <Bloque titulo={t.comoVaElMes}>
          <RitmoDelMes acumulado={acumulado} ritmo={ritmo} diaDeHoy={diaDeHoy} />
        </Bloque>
      )}

      <Bloque titulo={t.enQueSeVa(nombreDelMes)}>
        {reparto.length === 0 ? (
          <EmptyState
            emoji="🧾"
            title={t.nadaGastado}
          />
        ) : (
          <EnQueSeVa reparto={reparto} sePasan={sePasan} mesAnterior={mesAnterior} />
        )}
      </Bloque>

      {/* Sin nada que entre no hay proporción que dar, y el bloque no se pinta en
          vez de enseñar un hueco: es lo que pasa en un mes sin fijos puestos, que
          ya tiene su propio aviso en «Este mes». */}
      {entrada && (
        <Bloque titulo={t.deCadaCien(nombreDelMes)}>
          <DeCadaCien entrada={entrada} />
        </Bloque>
      )}
    </div>
  )
}
