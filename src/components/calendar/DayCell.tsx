import type { CSSProperties } from 'react'
import { format, isWeekend, parseISO } from 'date-fns'
import { eventColor, fondoDePersona, fondoDePersonaApagado, resolveAssignee } from '@/lib/assignees'
import { eventoYaPasado, franjasDeAusencia, holidayName, isHoliday, isPlan, isVacation } from '@/lib/events'
import type { AusenciasDelDia } from '@/lib/ausencias'
import { FAMILY_COLOR } from '@/lib/constants'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import type { Child, Event, EventKind, FamilyMember, Task } from '@/types'
import type { TiempoDelDia } from '@/lib/tiempo'
import { ChipTiempo, LluviaDelDia, useEtiquetaDelTiempo } from './ChipTiempo'
import { DayActivity, resumenDelDia } from './DayActivity'

/**
 * Un día como sitio al que ir, no como resumen de lo que pasa en él.
 *
 * La comparten la tira de siete días de Inicio y la rejilla del mes: el mismo número, los mismos
 * recuentos y las mismas franjas de ausencia.
 *
 * **En el móvil la celda entera es un solo botón** (27-12-2026): el número, la franja de quien falta,
 * los recuentos y el tiempo eligen el mismo día. Las franjas iban encima del número, fuera del botón y a
 * 3 px del borde, así que tocarlas no hacía nada y se leían como un subrayado de la semana de arriba.
 * Ahora van **debajo del número, en una fila reservada**. La celda no escribe títulos (a 390 px son ~50 px)
 * ni lleva tooltip: tocar el día enseña su detalle debajo.
 */

/** Cuántos títulos se escriben en la celda antes de pasar a contarlos. Escritorio. Eran tres con la hora delante; con la hora encima, dos ocupan lo mismo. */
const MAX_TITULOS = 2

/** Cuántos nombres de festivo caben en la celda. Los festivos de un día rara vez pasan de uno. */
const MAX_FESTIVOS = 2

/**
 * El alto de la fila de franjas: una línea por carril, con el carril reservado por la rejilla entera
 * (`franjasDeLosDias`), para que los números y los recuentos de una semana queden a la misma altura haya o
 * no ausencias ese día. Va en una variable porque sale de una cuenta y Tailwind no la admite como clase:
 * cada línea mide 4 px en el móvil y 6 en escritorio (`.franja-ausencia`), con 2 px entre ellas.
 */
function estiloDeCarriles(carriles: number): CSSProperties {
  return { '--carriles': carriles } as CSSProperties
}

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
   * Que ese día **no hay nadie**: todos los adultos con cuenta fuera y por lo mismo (`familyAbsenceKind`).
   * Lo pinta una sola franja amarilla, que llega en `ausencias`; aquí sirve para decirlo en palabras.
   */
  familia?: EventKind | null
  /** Las franjas de ese día, con su carril, y cuántas no caben. Las reparte `franjasDeLosDias` mirando la rejilla entera. */
  ausencias?: AusenciasDelDia
  /** Cuántas líneas de franja reserva la celda, tengan o no algo que pintar: el mismo número en toda la rejilla. */
  carriles: number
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
  familia = null,
  ausencias,
  carriles,
  onCreate,
  onOpenEvent,
}: DayCellProps) {
  const t = useT()
  const idioma = useIdioma()
  const etiquetaDelTiempo = useEtiquetaDelTiempo()
  const festivos = events.filter(isHoliday)
  // La trama es de la casa entera (sábado, domingo y festivo). Las ausencias no
  // la usan: de quién es lo lleva la franja.
  const esDiaLibre = isWeekend(day) || festivos.length > 0
  // Los planes por hora, con los de todo el día primero (como la agenda), para
  // que el "+n más" recorte lo último del día y no lo último de la lista. Son los que
  // se cuentan en «● 2»: ni festivos ni ausencias, que ya dicen la trama y la franja.
  const planes = events.filter(isPlan).sort((a, b) => {
    if (a.all_day !== b.all_day) return a.all_day ? -1 : 1
    return a.start_at.localeCompare(b.start_at)
  })
  const ahora = new Date()

  /**
   * Hoy es la celda entera en salmón claro (el azul de antes se comía los iconos
   * del tiempo) y el número, sin disco. Número en `hoy-strong` sobre `hoy`: 5,3:1.
   * El día elegido es un aro verde en el número (en escritorio, el borde de la
   * celda): hoy es relleno y elegido es aro, y cuando coinciden se ven las dos.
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
   * aro es del verde fuerte: el claro no se ve sobre el salmón.
   */
  const sombraDeCelda = isSelected
    ? isToday
      ? 'lg:shadow-[inset_0_0_0_2px_var(--color-primary-strong)]'
      : 'lg:shadow-[inset_0_0_0_2px_var(--color-primary-line)]'
    : ''

  const fecha = format(day, t.calendario.formatos.celda, { locale: localeDeFechas(idioma) })
  // Quién falta, con nombre: todas las ausencias que la franja de la casa no resume, quepan o no en la celda.
  const ausentes = franjasDeAusencia(events, familia).map(event => ({
    nombre: resolveAssignee(event, members, kids)?.name ?? t.comun.familia,
    kind: isVacation(event) ? 'vacaciones' as const : 'descanso' as const,
  }))
  const resumen = resumenDelDia({ planes: planes.length, tareas: tasks.length, ausentes, familia }, t.calendario)
  const franjas = ausencias?.franjas ?? []
  const ocultas = ausencias?.ocultas ?? 0

  return (
    /**
     * La celda es un contenedor y no un botón: un botón no puede llevar botones
     * dentro (los títulos de escritorio). En el móvil el botón del día la ocupa entera.
     */
    <div
      // El doble clic va en el contenedor y no en el botón del día, que en
      // escritorio solo ocupa la parte de arriba. `touch-manipulation` apaga el
      // zoom por doble toque, que se comería el gesto en el móvil.
      onDoubleClick={() => onCreate?.(day)}
      /**
       * **Un clic en el hueco de la celda también elige el día** (28-12-2026). En escritorio el botón del
       * día solo ocupa la fila del número (debajo van los títulos, que son botones suyos y no pueden ir
       * dentro), y el resto de la casilla —medía más de 100 px de alto— no respondía. El clic que nace en
       * un botón (el del día, un título, «+N más») ya hace lo suyo y aquí se ignora. El teclado no cambia:
       * se llega al día por su botón.
       */
      onClick={e => {
        if (!(e.target as HTMLElement).closest('button')) onSelect(day)
      }}
      className={`relative flex w-full touch-manipulation flex-col min-h-[52px] border-b border-r border-line lg:cursor-pointer lg:min-h-[max(104px,calc((100vh-26rem)/6))] ${
        /**
         * Sábado, domingo y festivo llevan la misma trama diagonal (`dia-libre`
         * en `globals.css`). Muy separada (1 px cada 7) porque la celda escribe
         * títulos a 10 px encima. Hoy no la lleva: ensuciaría el salmón.
         */
        esDiaLibre && !isToday ? 'dia-libre' : ''
      } ${
        // El día elegido va **después** de `dia-libre` para que su verde claro
        // gane a la trama. Hoy manda sobre el elegido (que se dice con el aro).
        // En móvil el elegido no lleva relleno.
        isToday ? 'bg-hoy' : isSelected ? 'lg:bg-primary-tint' : ''
      } ${sombraDeCelda}`}
    >
    <button
      type="button"
      onClick={() => onSelect(day)}
      aria-pressed={isSelected}
      // El día y lo que tiene, en palabras —cuántos planes y tareas, y quién falta con su nombre— y, al
      // final, el tiempo: dentro de un botón el `aria-label` del dibujo no se lee.
      aria-label={[`${fecha}, ${resumen}`, etiquetaDelTiempo(tiempo)].filter(Boolean).join(', ')}
      // **Sin relleno lateral**, para que la franja de dos días seguidos se toque. `flex-1` en el móvil:
      // el botón llena la celda y tocar en cualquier punto elige el día. `active:` y no solo `hover:`:
      // con el dedo no hay hover.
      className={`relative flex w-full flex-1 flex-col items-stretch rounded-xl pb-1 pt-1 lg:flex-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-strong active:bg-surface ${
        isSelected ? '' : isToday ? 'hover:bg-white/40' : 'hover:bg-canvas'
      }`}
    >
      <span className="flex justify-center lg:justify-start lg:pl-1">
        <span
          className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold transition-colors lg:w-auto lg:justify-start ${numberClass}`}
        >
          {dayNumber}
        </span>
      </span>
      {/**
        * **Las franjas de quien falta, justo debajo del número** y en una fila reservada: una línea por
        * carril, **continua para las vacaciones y discontinua para los descansos**, en el color de cada
        * persona (o el amarillo de la casa, si no queda nadie). Cada ausencia va en el mismo carril todo su
        * tramo y se redondea donde empieza y acaba de verdad, para que los días de en medio encadenen.
        * Las que no caben se cuentan en «+N»; el detalle del día las dice todas.
        */}
      {carriles > 0 && (
        <span className="carriles-ausencia relative mt-1 flex flex-col gap-[2px]" style={estiloDeCarriles(carriles)} aria-hidden>
          {Array.from({ length: carriles }, (_, carril) => {
            const franja = franjas.find(f => f.carril === carril)
            if (!franja) return <span key={carril} className="franja-hueco" />
            const color = franja.evento ? eventColor(franja.evento, members, kids) : FAMILY_COLOR
            const redondeo = `${franja.primero ? 'ml-0.5 rounded-l-full' : ''} ${franja.ultimo ? 'mr-0.5 rounded-r-full' : ''}`
            return (
              <span
                key={carril}
                data-franja={franja.kind}
                data-franja-de={franja.evento ? franja.evento.id : 'familia'}
                className={`franja-ausencia ${franja.kind === 'descanso' ? 'franja-descanso' : ''} ${redondeo}`}
                style={{ '--color-franja': color } as CSSProperties}
              />
            )
          })}
          {ocultas > 0 && (
            <span data-ausencias-ocultas className="absolute right-0 top-1/2 -translate-y-1/2 rounded-full bg-white px-0.5 text-[9px] font-black leading-none text-ink ring-1 ring-line">
              {t.calendario.ausencia.otras(ocultas)}
            </span>
          )}
        </span>
      )}
      {/* Los recuentos son solo de móvil; en escritorio caben los títulos. */}
      <span className="mt-1 lg:hidden">
        <DayActivity planes={planes.length} tareas={tasks.length} />
      </span>
      <DayChips festivos={festivos} />
      {/* El tiempo del día, **todo junto en una línea** y **al pie de la celda** en el móvil (`mt-auto`): el
          dibujo y `máx/mín°` (`⛅ 22/14°`). `reservaTiempo` deja la línea reservada aunque ese día no tenga
          previsión, para que las filas midan igual. En escritorio, **a la derecha de la fila del número**:
          dibujo, máxima (y mínima desde `xl`) y, desde `xl`, la lluvia (salvo entre 1400 y 1439 px, donde el
          mes se estrecha para dejar sitio a la agenda). Fuera del flujo, así que no hace crecer la celda. */}
      <span className={`pointer-events-none mt-auto pt-0.5 ${reservaTiempo ? 'flex h-3.5' : 'hidden lg:flex'} items-center justify-center gap-1 lg:absolute lg:right-1 lg:top-3 lg:mt-0 lg:h-4 lg:gap-0.5 lg:pt-0`}>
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
