import type { CSSProperties } from 'react'
import { format, isWeekend, parseISO } from 'date-fns'
import { eventColor, fondoDePersona, fondoDePersonaApagado } from '@/lib/assignees'
import { eventoYaPasado, franjasDeAusencia, holidayName, isHoliday, isPlan, isRestDay, isVacation, topeDeFranjas, vacationEdges } from '@/lib/events'
import { FAMILY_COLOR } from '@/lib/constants'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import type { Child, Event, EventKind, FamilyMember, Task } from '@/types'
import type { TiempoDelDia } from '@/lib/tiempo'
import { ChipTiempo, LluviaDelDia, useEtiquetaDelTiempo } from './ChipTiempo'
import { DayActivity, marcasDelDia, resumenDelDia } from './DayActivity'

/**
 * Un día como sitio al que ir, no como resumen de lo que pasa en él.
 *
 * La comparten la tira de siete días y la rejilla del mes: el mismo número, el
 * mismo punto y la misma franja de ausencia. La tira pone encima la inicial del
 * día de la semana porque sus columnas ruedan y no hay cabecera fija.
 *
 * La celda en móvil no escribe títulos (a 390 px son ~50 px), no lleva tooltip
 * (tocar el día enseña su detalle debajo) y es un solo botón: no puede haber
 * controles por debajo del mínimo de toque.
 */

/** Cuántos títulos se escriben en la celda antes de pasar a contarlos. Escritorio. Eran tres con la hora delante; con la hora encima, dos ocupan lo mismo. */
const MAX_TITULOS = 2

/** Cuántos nombres de festivo caben en la celda. Los festivos de un día rara vez pasan de uno. */
const MAX_FESTIVOS = 2

/**
 * Lo que mide una franja de ausencia, en píxeles. Es el `height` de
 * `.franja-ausencia` en `globals.css`, repetido aquí porque el carril que las
 * reserva se calcula en JavaScript: son N franjas de alto conocido, y Tailwind
 * no admite una clase con un número que sale de una cuenta.
 */
export const ALTO_FRANJA = 7

/**
 * Lo que separa el carril de la línea de arriba de la celda, en píxeles.
 *
 * El carril es del mismo gris que las líneas de la rejilla: pegado al borde se
 * leía como un subrayado de la fila de **arriba**. Solo se paga si hay carril.
 */
const AIRE_CARRIL = 2

/**
 * El hueco que reserva el carril de ausencias, con su aire. Solo en escritorio:
 * va en variables y no en `height` para que lo recoja `CARRIL`, que solo lo
 * aplica en `lg:` (en móvil el carril no ocupa sitio).
 */
export function estiloDeCarril(carril: number): CSSProperties {
  return {
    '--alto-carril': `${carril * ALTO_FRANJA}px`,
    '--aire-carril': `${carril > 0 ? AIRE_CARRIL : 0}px`,
  } as CSSProperties
}

/**
 * El contenedor de las franjas. En escritorio, en el flujo y con el alto
 * reservado por el mes entero. En móvil, **encima** de la celda, a 3 px del
 * borde y sin empujar nada: el número baja (`pt-3`) en todas las celdas, así las
 * filas miden igual haya o no ausencias.
 */
export const CARRIL = 'absolute inset-x-0 top-[3px] flex flex-col gap-px lg:static lg:block lg:h-[var(--alto-carril)] lg:mt-[var(--aire-carril)] lg:flex-shrink-0'


interface DayCellProps {
  day: Date
  dayNumber: number
  isToday: boolean
  isSelected: boolean
  /** Si el día es del mes de al lado: se pinta con el número apagado (ver `MonthGrid`). */
  fueraDeMes?: boolean
  events: Event[]
  /** Tareas que vencen este día, ya arrastradas a hoy si venían atrasadas. */
  tasks: Task[]
  kids: Child[]
  members: FamilyMember[]
  /** El tiempo de ese día, que la celda resume arriba del número. Sin él (sin ciudad, o fuera de los 16 días) no lleva nada. */
  tiempo?: TiempoDelDia
  /** Si el mes tiene previsión: la celda deja arriba 6 px más para el tiempo, tenga o no el suyo ese día. */
  reservaTiempo?: boolean
  onSelect: (day: Date) => void
  /**
   * Que ese día **no hay nadie**: todos los adultos con cuenta fuera y por lo
   * mismo. Lo calcula `MonthGrid` (necesita mirar el día de al lado para saber
   * dónde acaba el tramo). Sustituye a las franjas de cada persona por una sola
   * en el amarillo de la casa; el porqué, en `familyAbsenceKind`.
   */
  ausenciaFamiliar?: { kind: EventKind; primero: boolean; ultimo: boolean } | null
  /**
   * Cuántas franjas de ausencia reserva la celda, tengan o no algo que pintar.
   * Lo decide `carrilDeAusencias` mirando el **mes entero**, para que los números
   * queden a la misma altura en todas las celdas.
   */
  carril: number
  /**
   * Apuntar algo ese día, con **doble clic** en la celda. El clic simple sigue
   * siendo elegir el día; con teclado se apunta con el `+` de la cabecera.
   */
  onCreate?: (day: Date) => void
  /**
   * Abrir un evento desde la celda. Solo lo usa escritorio, que es donde la
   * celda escribe títulos: en móvil no hay nada escrito que pulsar.
   */
  onOpenEvent?: (event: Event) => void
}

/**
 * El nombre de un festivo, cuando tiene uno propio (la trama ya dice que lo es).
 * En móvil no cabe y no se pinta. Las ausencias no se pintan aquí sino como
 * franjas; quién es y hasta cuándo lo dice `Availability`.
 */
function DayChips({ festivos }: { festivos: Event[] }) {
  if (festivos.length === 0) return null

  return (
    <span className="flex w-full flex-col gap-px" aria-hidden>
      {festivos.slice(0, MAX_FESTIVOS).map(event => holidayName(event) && (
        <span
          key={event.id}
          className="hidden w-full truncate px-1 text-[11px] font-bold uppercase leading-tight tracking-wide text-muted lg:block"
        >
          {holidayName(event)}
        </span>
      ))}
    </span>
  )
}

export function DayCell({
  day,
  dayNumber,
  isToday,
  isSelected,
  fueraDeMes = false,
  events,
  tasks,
  kids,
  members,
  tiempo,
  reservaTiempo = false,
  onSelect,
  ausenciaFamiliar,
  carril,
  onCreate,
  onOpenEvent,
}: DayCellProps) {
  const t = useT()
  const idioma = useIdioma()
  const etiquetaDelTiempo = useEtiquetaDelTiempo()
  const vacaciones = events.filter(isVacation)
  const descansos = events.filter(isRestDay)
  const festivos = events.filter(isHoliday)
  // La trama es de la casa entera (sábado, domingo y festivo). Las ausencias no
  // la usan: de quién es lo lleva la franja.
  const esDiaLibre = isWeekend(day) || festivos.length > 0
  // Las ausencias que la franja de la casa **no** dice (quien no tiene cuenta, o
  // está fuera por otro motivo). El porqué, en `franjasDeAusencia`.
  const ausencias = franjasDeAusencia(events, ausenciaFamiliar?.kind ?? null)
  // Las que además caben: el resumen en palabras las dice todas.
  const franjas = ausencias.slice(0, topeDeFranjas(ausenciaFamiliar?.kind ?? null))
  // Los planes por hora, con los de todo el día primero (como la agenda), para
  // que el "+n más" recorte lo último del día y no lo último de la lista.
  const planes = events.filter(isPlan).sort((a, b) => {
    if (a.all_day !== b.all_day) return a.all_day ? -1 : 1
    return a.start_at.localeCompare(b.start_at)
  })
  const ahora = new Date()
  const marcas = marcasDelDia(events, tasks, members, kids, ahora)

  /**
   * Hoy es la celda entera en salmón claro (el azul de antes se comía los iconos
   * del tiempo) y el número, sin disco. Claro y no pleno porque los puntos de cada
   * persona van encima: sobre un tono pleno un punto Cuero daba 1,2:1. Número en
   * `hoy-strong` sobre `hoy`: 5,3:1. El día elegido es un aro
   * verde en el número (en escritorio, el borde de la celda): hoy es relleno y
   * elegido es aro, y cuando coinciden se ven las dos.
   */
  const numberClass = (() => {
    if (isToday && isSelected) return 'text-hoy-strong shadow-[inset_0_0_0_2px_var(--color-primary-strong)] lg:shadow-none'
    if (isToday) return 'text-hoy-strong'
    if (isSelected) return `shadow-[inset_0_0_0_2px_var(--color-primary-strong)] lg:shadow-none ${esDiaLibre ? 'text-muted lg:text-ink' : 'text-ink'}`
    // Del mes de al lado, apagado a propósito: se toca igual, pero no es de este mes.
    if (fueraDeMes) return 'text-muted-soft'
    // Sin la trama en móvil, el fin de semana y el festivo se dicen en el número.
    return esDiaLibre ? 'text-muted lg:text-ink' : 'text-ink'
  })()

  /**
   * El borde de la celda **en escritorio**, cuando es la elegida: un aro verde. En
   * móvil la celda no lleva nada y el aro va en el número. Si además es hoy, el
   * aro es del verde fuerte: el claro no se ve sobre el azul.
   */
  const sombraDeCelda = isSelected
    ? isToday
      ? 'lg:shadow-[inset_0_0_0_2px_var(--color-primary-strong)]'
      : 'lg:shadow-[inset_0_0_0_2px_var(--color-primary-line)]'
    : ''

  const fecha = format(day, t.calendario.formatos.celda, { locale: localeDeFechas(idioma) })
  const resumen = resumenDelDia({
    planes: events.length - vacaciones.length - descansos.length,
    tareas: tasks.length,
    // Los mismos que pintan franja: con la casa entera fuera, "la familia" ya
    // cuenta a los adultos con cuenta y no hay que contarlos dos veces.
    vacaciones: ausencias.filter(isVacation).length,
    descansos: ausencias.filter(isRestDay).length,
    familia: ausenciaFamiliar?.kind ?? null,
  }, t.calendario)

  return (
    /**
     * La celda es un contenedor y no un botón: un botón no puede llevar botones
     * dentro (los títulos de escritorio). El botón del día ocupa la parte de arriba.
     */
    <div
      // El doble clic va en el contenedor y no en el botón del día, que en
      // escritorio solo ocupa la parte de arriba. `touch-manipulation` apaga el
      // zoom por doble toque, que se comería el gesto en el móvil.
      onDoubleClick={() => onCreate?.(day)}
      className={`relative flex w-full touch-manipulation flex-col min-h-[52px] border-b border-r border-line lg:min-h-[max(104px,calc((100vh-26rem)/6))] ${
        /**
         * Sábado, domingo y festivo llevan la misma trama diagonal (`dia-libre`
         * en `globals.css`). Muy separada (1 px cada 7) porque la celda escribe
         * títulos a 10 px encima. Hoy no la lleva: ensuciaría el azul.
         */
        esDiaLibre && !isToday ? 'dia-libre' : ''
      } ${
        // El día elegido va **después** de `dia-libre` para que su verde claro
        // gane a la trama. Hoy manda sobre el elegido (que se dice con el aro).
        // En móvil el elegido no lleva relleno.
        isToday ? 'bg-hoy' : isSelected ? 'lg:bg-primary-tint' : ''
      } ${sombraDeCelda}`}
    >
      {/**
        * Las franjas de ausencia, fuera del flujo y **antes que nada**, para que
        * no se confundan con la etiqueta de un evento. Se redondea donde el tramo
        * empieza y acaba de verdad, para que los días de en medio encadenen.
        * Decorativas: a 7 px no llegarían al mínimo de toque; se editan desde
        * `Availability`.
        *
        * Si los adultos con cuenta están todos fuera por lo mismo, va **una sola
        * franja amarilla** (`FAMILY_COLOR`, "de toda la casa"), la primera y
        * acompañada de las de quien no tiene cuenta (`franjasDeAusencia`).
        *
        * El carril reserva alto aunque este día no tenga nada, medido por el mes
        * entero (`carrilDeAusencias`).
        */}
      <span className={CARRIL} style={estiloDeCarril(carril)} aria-hidden>
        {ausenciaFamiliar && (() => {
          const redondeo = `${ausenciaFamiliar.primero ? 'rounded-l-full' : ''} ${ausenciaFamiliar.ultimo ? 'rounded-r-full' : ''}`
          return (
            <span className={`franja-ausencia ${redondeo}`}>
              <span className={`block h-full w-full ${redondeo}`} style={{ backgroundColor: FAMILY_COLOR }} />
            </span>
          )
        })()}
        {franjas.map(event => {
          const { primero, ultimo } = isVacation(event) ? vacationEdges(event, day) : { primero: true, ultimo: true }
          const redondeo = `${primero ? 'rounded-l-full' : ''} ${ultimo ? 'rounded-r-full' : ''}`
          return (
            <span key={event.id} className={`franja-ausencia ${redondeo}`}>
              <span
                className={`block h-full w-full ${redondeo}`}
                style={{ backgroundColor: eventColor(event, members, kids) }}
              />
            </span>
          )
        })}
      </span>

    <button
      type="button"
      onClick={() => onSelect(day)}
      aria-pressed={isSelected}
      // El día y lo que tiene, en palabras (incluido cuántas personas están fuera) y, al
      // final, el tiempo: dentro de un botón el `aria-label` del dibujo no se lee.
      aria-label={[`${fecha}, ${resumen}`, etiquetaDelTiempo(tiempo)].filter(Boolean).join(', ')}
      // Sin relleno lateral, para que la franja de dos días seguidos se toque.
      // `active:` y no solo `hover:`: con el dedo no hay hover.
      className={`relative flex w-full flex-col items-center gap-0.5 rounded-xl pb-1 pt-3 lg:items-start lg:pl-1 lg:pt-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-strong active:bg-surface ${
        isSelected ? '' : isToday ? 'hover:bg-white/40' : 'hover:bg-canvas'
      }`}
    >
      <span
        className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold transition-colors lg:w-auto lg:justify-start ${numberClass}`}
      >
        {dayNumber}
      </span>
      {/* Los puntos son solo de móvil; en escritorio caben los títulos. */}
      <span className="lg:hidden">
        <DayActivity marcas={marcas} />
      </span>
      <DayChips festivos={festivos} />
      {/* El tiempo del día, **todo junto en una línea** (24-12-2026, «se ve raro»: eran tres piezas sueltas
          alrededor del número). En móvil, **abajo del todo**, bajo los puntos: el dibujo y `máx/mín°`
          (`⛅ 22/14°`); la lluvia no cabe en una celda de ~51 px y la dice el dibujo y el detalle del día.
          `reservaTiempo` deja la línea reservada aunque ese día no tenga previsión, para que las filas
          midan igual. En escritorio, **a la derecha de la misma fila del número**, que pasa a la
          izquierda: dibujo, máxima (y mínima desde `xl`) y, desde `xl`, la lluvia (salvo entre 1400 y 1439 px, donde
          el mes se estrecha para dejar sitio a la agenda y no cabe). Fuera del flujo, así
          que no hace crecer la celda. Todo es una sola caja y un solo `data-tiempo`. */}
      <span className={`pointer-events-none ${reservaTiempo ? 'flex h-3' : 'hidden lg:flex'} items-center justify-center gap-1 lg:absolute lg:right-1 lg:top-3 lg:h-4 lg:gap-0.5`}>
        <ChipTiempo dia={tiempo} forma="mes" />
        <LluviaDelDia dia={tiempo} className="max-xl:hidden min-[1400px]:max-[1439px]:hidden" />
      </span>
    </button>

      {/* Solo en escritorio. Pocos títulos y el resto contado: una celda que
          crece descuadra la rejilla. Las tareas van contadas, no una a una. */}
      <div className="mt-0.5 hidden w-full flex-col gap-px px-0.5 lg:flex">
        {planes.slice(0, MAX_TITULOS).map(event => (
          <button
            key={event.id}
            type="button"
            data-pasado={eventoYaPasado(event, ahora) ? 'true' : undefined}
            onClick={() => onOpenEvent?.(event)}
            // El doble clic de la celda apunta algo nuevo; sobre un título no debe llegar al contenedor.
            onDoubleClick={e => e.stopPropagation()}
            // Nombre accesible escrito ("Revisión del coche, a las 9:00"): con la
            // hora en su propio `<span>` se leería "9:00Revisión del coche".
            aria-label={event.all_day
              ? event.title
              : t.calendario.celda.aLas(event.title, format(parseISO(event.start_at), 'H:mm'))}
            /**
             * El color de la persona va al fondo del título al 50 %: sobre él
             * todos los colores de la paleta admiten tinta y ninguno texto blanco.
             */
            className="etiqueta-persona flex min-h-5 w-full min-w-0 flex-col px-1 py-px text-left text-[11px] leading-tight transition-shadow hover:shadow-sm"
            style={{ backgroundColor: (eventoYaPasado(event, ahora) ? fondoDePersonaApagado : fondoDePersona)(eventColor(event, members, kids)) }}
          >
            {/**
              * **La hora encima del título** (27-12-2026): delante, en una celda de ~110 px, se comía un tercio del
              * ancho y «10:30 Pediatra de Cris» se quedaba en «10:30 Pediatra d…». Encima, el título tiene la celda
              * entera y la hora sigue a la vista. Cuesta una línea por plan, y por eso se escriben dos y no tres
              * (`MAX_TITULOS`): la celda mide lo mismo que antes y el resto sigue contado en «+N más». Sin cero
              * ("9:00") y `tabular-nums`. Los de todo el día no llevan hora.
              */}
            {!event.all_day && (
              <span className="font-black tabular-nums opacity-70">
                {format(parseISO(event.start_at), 'H:mm')}
              </span>
            )}
            <span className="block min-w-0 truncate">{event.title}</span>
          </button>
        ))}
        {/* Pulsable: elige el día, que abre `DayPanel` debajo de la rejilla. Con
            `min-h-4` no llega al mínimo de toque: es escritorio, con ratón. */}
        {planes.length > MAX_TITULOS && (
          <button
            type="button"
            onClick={() => onSelect(day)}
            onDoubleClick={e => e.stopPropagation()}
            className="min-h-4 rounded pl-2.5 text-left text-[11px] font-bold leading-tight text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-strong"
          >
            {t.calendario.celda.mas(planes.length - MAX_TITULOS)}
          </button>
        )}
        {tasks.length > 0 && (
          <span className="pl-2.5 text-[11px] font-bold leading-tight text-muted" aria-hidden>
            {t.calendario.tareas(tasks.length)}
          </span>
        )}
      </div>
    </div>
  )
}
