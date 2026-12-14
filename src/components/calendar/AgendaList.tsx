'use client'

import { useEffect, useRef, useState } from 'react'

import {
  addDays,
  compareAsc,
  eachDayOfInterval,
  format,
  isSameMonth,
  isToday,
  parseISO,
  startOfDay,
} from 'date-fns'
import { EmptyState } from '@/components/ui/EmptyState'
import { SearchField } from '@/components/ui/SearchField'
import type { Event, Child, FamilyMember, Task } from '@/types'
import { agruparPorPersona, tramoDeAgenda } from '@/lib/agenda'
import { buildAssignees, eventColor, fondoDePersona, fondoDePersonaApagado, resolveAssignee } from '@/lib/assignees'
import { getLocalDateString } from '@/lib/date-utils'
import { eventCoversDay, eventoYaPasado, isHoliday, isPlan } from '@/lib/events'
import { capitalize } from '@/lib/text'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { DayTasks } from './DayTasks'

/**
 * La agenda: lo que pasa el día elegido y, debajo, lo que viene.
 *
 * Son dos bloques y no uno, que es el cambio de fondo respecto a la lista de
 * antes. Esa metía el día elegido como una fila más entre las demás, así que la
 * pregunta de la pantalla —"¿qué tengo hoy?"— se contestaba con el mismo tamaño
 * de letra que "¿y el jueves que viene?". Ahora el día elegido es el titular,
 * con su hora y de quién es cada cosa, y los próximos días van en una lista
 * compacta detrás.
 *
 * También es lo que se enseña al buscar: una búsqueda atraviesa todo el
 * calendario, pasado incluido, y no cabe en un solo día.
 */

/** Cuántos días por delante mira la lista de próximos días. */
const DIAS_POR_DELANTE = 45

interface AgendaListProps {
  /**
   * Día en el que arranca la lista: **hoy** mientras se mire el mes de hoy, y el
   * **día 1 del mes que se esté mirando** en cualquier otro (13-09-2026). Lo
   * decide `CalendarView`, que es quien sabe qué mes hay puesto, y el porqué
   * está allí, en `desdeAgenda`.
   *
   * Lo que **no** mueve el ancla es elegir un día: para eso está `focusDay`, que
   * desliza en vez de reencuadrar.
   */
  desde: Date
  /**
   * Día al que deslizarse cuando cambia. Es lo que hace útil la rejilla del mes:
   * tocar un día no reencuadra la lista —eso escondía todo lo anterior— sino que
   * la desliza hasta él.
   */
  focusDay?: Date
  events: Event[]
  kids: Child[]
  members: FamilyMember[]
  /** Tareas pendientes con fecha, para pintarlas en su día junto a los eventos. */
  tasks?: Task[]
  onToggleTask?: (id: string) => void
  /** Buscador de eventos. Sin él, la agenda se comporta como siempre. */
  buscador?: {
    valor: string
    onChange: (valor: string) => void
    /** Coincidencias en TODO el calendario, no solo en el tramo pintado. */
    coincidencias: Event[]
  }
  onEdit: (event: Event) => void
  onAdd: (day?: Date) => void
}

/** El ancla de cada día en el DOM, para poder deslizarse hasta él desde el mes. */
function idDeDia(day: Date): string {
  return `dia-${getLocalDateString(day)}`
}

function sortEvents(events: Event[]): Event[] {
  return [...events].sort((a, b) => {
    if (a.all_day && !b.all_day) return -1
    if (!a.all_day && b.all_day) return 1
    return compareAsc(parseISO(a.start_at), parseISO(b.start_at))
  })
}

/**
 * Un evento en una línea: color, hora, título y de quién es. El color va como
 * punto y no como barra lateral porque ya no hay tarjeta que bordear. El
 * nombre se queda —aunque el color ya lo diga— porque el color solo habla si
 * te lo sabes, y quién tiene la cita es media pregunta de la agenda.
 *
 * Lo que no es de nadie dice **"Familia"** (24-08-2026). Antes se quedaba sin
 * texto y solo lo decía el punto amarillo, que es justo lo que no queríamos:
 * saberse la paleta para entender a quién afecta. Va en gris y no en el amarillo
 * de la familia porque ese color no tiene contraste suficiente como texto — para
 * eso existe `sand-strong`—, y aquí basta con que la palabra esté.
 *
 * `mostrarPersona` la apaga cuando la lista va agrupada por persona: ahí el
 * nombre ya está en el rótulo de arriba y repetirlo en cada fila es decir tres
 * veces "Marta" para tres citas de Marta. El título recupera ese ancho.
 */
/**
 * Una fila de la lista: la hora, el título y de quién es.
 *
 * Se exporta desde el 28-08-2026 para el panel del día de la vista Mes en móvil
 * (`DayPanel`), que enseña lo mismo y no tenía por qué pintarlo de otra manera:
 * dos filas distintas para el mismo evento a dos dedos de distancia es
 * exactamente el tipo de incoherencia que la agenda y la celda del mes ya
 * arreglaron el 26-08-2026.
 */
export function EventRow({ event, kids, members, onEdit, mostrarPersona = true }: { event: Event; kids: Child[]; members: FamilyMember[]; onEdit: (event: Event) => void; mostrarPersona?: boolean }) {
  const t = useT()
  const asignado = resolveAssignee(event, members, kids)
  // Un festivo no es de nadie: ni lleva el amarillo de "Familia" —que lo
  // confundiría con algo de toda la casa— ni dice un nombre. Dice lo que es.
  const festivo = isHoliday(event)
  const color = festivo ? 'var(--color-line)' : eventColor(event, members, kids)
  const hora = event.all_day ? t.calendario.todoElDia : format(parseISO(event.start_at), 'HH:mm')
  const quien = festivo ? t.calendario.festivo : asignado?.name ?? t.comun.familia
  // Lo que ya ha pasado se apaga: el color de la persona, más suave, y el título
  // en gris. **No** se baja la opacidad de la fila entera: eso se comía también el
  // contraste del texto, y «¿a qué hora fue?» se sigue leyendo (`muted` da 4,8:1).
  const pasado = eventoYaPasado(event, new Date())

  return (
    <button
      type="button"
      onClick={() => onEdit(event)}
      title={`${event.title} · ${quien}`}
      data-pasado={pasado ? 'true' : undefined}
      className="flex min-h-11 w-full items-baseline gap-2 rounded-lg px-1.5 py-3 text-left transition-colors hover:bg-canvas"
    >
      <span className="text-[11px] font-bold text-muted flex-shrink-0 tabular-nums">{hora}</span>
      <span className={`min-w-0 flex-1 ${pasado ? 'text-muted' : 'text-ink'}`}>
        <span className="block text-sm font-semibold max-lg:line-clamp-2 max-lg:wrap-anywhere lg:truncate">{event.title}</span>
      </span>
      {/**
        * **El color va al fondo del nombre, y el punto se va** (26-08-2026).
        * Eran dos cosas que mirar para decir una: de quién es. Es el mismo
        * cambio que hizo la celda del mes, y ahora las dos filas —la de la
        * rejilla y la de la lista— hablan igual.
        *
        * Con el punto, lo de toda la familia era la única fila con color, porque
        * el amarillo no vale como texto —no llega al contraste— y el nombre se
        * escribía en gris. Al 50 % de fondo sí vale, así que "Familia" recupera
        * su color sin perder legibilidad.
        */}
      {mostrarPersona && (
        <span
          className="etiqueta-persona max-w-[4.5rem] flex-shrink-0 px-1 py-px text-[11px]"
          style={{ backgroundColor: pasado ? fondoDePersonaApagado(color) : fondoDePersona(color) }}
        >
          {quien}
        </span>
      )}
    </button>
  )
}

const TARJETA = 'overflow-hidden rounded-3xl border border-surface bg-white shadow-sm'
const ROTULO = 'px-1 text-xs font-bold uppercase tracking-widest text-muted'


/**
 * Un día de la lista: la fecha a la izquierda y lo que hay a la derecha.
 *
 * Es la fila de siempre, sacada a su propio componente porque ahora la usan los
 * **dos ejes** de la agenda: agrupada por días la pintan los tramos, y agrupada
 * por persona la pinta cada persona con lo suyo. La fila no cambia entre uno y
 * otro; lo único que cambia es el rótulo que tiene encima.
 */
function FilaDia({ day, events, tasks, kids, members, hoyStr, onEdit, onAdd, onToggleTask, mostrarPersona = true, mostrarMes = false, ancla = true }: {
  day: Date
  events: Event[]
  tasks: Task[]
  kids: Child[]
  members: FamilyMember[]
  hoyStr: string
  onEdit: (event: Event) => void
  /** Apuntar algo ese día, con doble clic en la fecha. */
  onAdd?: (day: Date) => void
  onToggleTask?: (id: string) => void
  mostrarPersona?: boolean
  mostrarMes?: boolean
  /**
   * Si esta fila es el destino al que se desliza el mes. Agrupando por persona
   * un mismo día sale en varias filas, y dos elementos con el mismo `id` dejan
   * el salto a merced de cuál encuentre el navegador primero: el ancla se la
   * queda la primera aparición del día y las demás van sin ella.
   */
  ancla?: boolean
}) {
  const t = useT().calendario
  const locale = localeDeFechas(useIdioma())
  const dayLabel = capitalize(format(day, t.formatos.dia, { locale }))
  // Hoy se marca en el chip de la fecha y no en el rótulo, que
  // ya dice "Hoy": es donde lo marca Google y donde lo busca el
  // ojo cuando la lista lleva rato deslizándose.
  const hoy = isToday(day)

  return (
    <li id={ancla ? idDeDia(day) : undefined} className="flex items-start gap-2 px-2 py-2">
      {/* La fecha **sigue sin ser un botón**: en una lista continua no lleva a
          ninguna parte, y anunciarse como "Ver 6 de septiembre" prometía un
          salto que ya no ocurre. Lo que sí hace desde el 28-08-2026 es apuntar
          algo ese día con **doble clic**, el mismo gesto que la celda del mes.
          Sigue sin ser un botón a propósito: un clic no hace nada, así que no
          hay nada que anunciar ni ninguna promesa que romper —quien va con
          teclado o lector de pantalla apunta con el `+` de la cabecera, como
          hasta ahora—. `touch-manipulation` apaga el zoom por doble toque del
          navegador, que si no se come el gesto en el móvil. */}
      <time
        dateTime={getLocalDateString(day)}
        onDoubleClick={() => onAdd?.(day)}
        className={`flex w-11 flex-shrink-0 touch-manipulation flex-col items-center py-1 ${hoy ? 'text-hoy-strong' : 'text-ink'}`}
      >
        {/* La fecha entera, solo para quien escucha. El chip
            dice "13 JUE", que con la vista basta y a oídas no:
            se leyó "trece jueves" cuando la fecha dejó de ser un
            botón con su etiqueta. */}
        <span className="sr-only">{dayLabel}</span>
        <span className="text-sm font-black leading-none" aria-hidden>{format(day, 'd')}</span>
        <span
          aria-hidden
          className={`mt-0.5 text-[9px] font-bold uppercase leading-none ${hoy ? 'text-hoy-strong' : 'text-muted'}`}
        >
          {format(day, 'EEE', { locale })}
        </span>
        {mostrarMes && (
          <span aria-hidden className="mt-0.5 text-[9px] font-bold uppercase leading-none text-muted">
            {format(day, 'MMM', { locale })}
          </span>
        )}
      </time>

      <div className="min-w-0 flex-1 self-center">
        {events.map(event => (
          <EventRow key={event.id} event={event} kids={kids} members={members} onEdit={onEdit} mostrarPersona={mostrarPersona} />
        ))}
        {onToggleTask && (
          <DayTasks
            tasks={tasks}
            kids={kids}
            members={members}
            hoy={hoyStr}
            onToggle={onToggleTask}
            mostrarPersona={mostrarPersona}
          />
        )}
      </div>
    </li>
  )
}

export function AgendaList({ desde, focusDay, events, kids, members, tasks = [], onToggleTask, buscador, onEdit, onAdd }: AgendaListProps) {
  /**
   * **El eje de la lista** (27-08-2026): por días, como siempre, o por persona.
   *
   * Son las dos preguntas de una casa con varios —"¿qué hay el jueves?" y "¿qué
   * lleva cada uno?"— y hasta ahora la lista solo contestaba la primera: quién
   * tiene cada cosa se decía fila a fila, en la etiqueta de la derecha, así que
   * verlo junto era ir sumando de memoria.
   *
   * Es un eje y no una vista nueva: la misma lista, los mismos días, el mismo
   * tramo de cuarenta y cinco días. Lo único que se mueve es el rótulo, que pasa
   * de ser el tramo a ser la persona. Por eso tampoco se recuerda entre visitas,
   * igual que la vista del calendario: se entra por la pregunta de siempre.
   */
  const [eje, setEje] = useState<'dia' | 'persona'>('dia')
  const t = useT().calendario
  const tc = useT().comun
  const locale = localeDeFechas(useIdioma())
  const rangeStart = startOfDay(desde)
  const rangeEnd = addDays(rangeStart, DIAS_POR_DELANTE)

  /**
   * Fuera de la lista: las **ausencias** y los **festivos**.
   *
   * Las ausencias, porque ocupan días seguidos y se repetirían en todos ellos: un
   * descanso de tres días salía tres veces con el mismo texto. Su sitio es la
   * etiqueta del día y el bloque de "Vacaciones y descansos", que lo dice una vez.
   *
   * Los festivos, porque **no son un plan** (26-08-2026). La lista contesta "¿qué
   * hay que hacer?" y un festivo no es algo que hacer: es cómo es el día. Salía
   * como una fila más, con su hora en "Todo el día", entre la revisión del coche
   * y la cena de los abuelos. En la rejilla la trama ya lo dice, y sin gastar una
   * fila de la agenda.
   */
  const conFecha = events.filter(isPlan)

  const hoyStr = getLocalDateString(new Date())

  const dayGroups = eachDayOfInterval({ start: rangeStart, end: rangeEnd }).map(day => {
    const diaStr = getLocalDateString(day)
    return {
      day,
      events: sortEvents(conFecha.filter(event => eventCoversDay(event, day))),
      // Una tarea vence un día concreto: la recurrente ya trae en `due_date` su
      // próxima fecha, así que aparece una sola vez y donde toca. Lo que venció
      // antes de hoy se arrastra a hoy: su día ya no se pinta —el tramo empieza
      // hoy— y desaparecer no es lo que le pasa a una tarea sin hacer.
      tasks: tasks.filter(task => task.due_date && (
        task.due_date < hoyStr ? diaStr === hoyStr : task.due_date === diaStr
      )),
    }
  })

  // **Una sola lista** (25-08-2026). El día en el que arranca entra como un día
  // más y es su rótulo —"Hoy", o su fecha— quien lo nombra. Antes tenía tarjeta
  // propia encima de "lo que viene", y eran dos capas de contenido diciendo lo
  // mismo de dos formas. Un día sin nada no se pinta, tampoco el primero: en una
  // lista continua un hueco vacío es ruido, y para añadir están el botón de la
  // cabecera y el `+` de cada fila.
  const conAlgo = dayGroups.filter(group => group.events.length > 0 || group.tasks.length > 0)

  // Los días ya vienen en orden, y los tramos también van de cerca a lejos, así
  // que agrupar es acumular seguido: en cuanto cambia el rótulo, empieza tramo
  // nuevo. No hace falta un mapa ni reordenar nada.
  const tramos: { titulo: string; dias: typeof conAlgo }[] = []
  for (const grupo of conAlgo) {
    const titulo = tramoDeAgenda(grupo.day, rangeStart, new Date(), t, locale)
    const ultimo = tramos[tramos.length - 1]
    if (ultimo && ultimo.titulo === titulo) ultimo.dias.push(grupo)
    else tramos.push({ titulo, dias: [grupo] })
  }

  /**
   * Las personas de la casa con lo suyo, en el orden de siempre: familia,
   * adultos, hijos. Quien no tiene nada en el tramo no sale.
   */
  const personas = buildAssignees(members, kids, tc.familia)
  const gruposPersona = agruparPorPersona(conAlgo, personas)

  /**
   * Qué fila se queda el ancla de cada día. Agrupando por persona un mismo día
   * sale bajo cada uno de los que tienen algo, y el salto desde el mes va por
   * `id`: se lo lleva la primera aparición, que es la que deja el día a la vista.
   */
  const anclaDe = new Map<string, string>()
  for (const grupo of gruposPersona) {
    for (const dia of grupo.dias) {
      const clave = getLocalDateString(dia.day)
      if (!anclaDe.has(clave)) anclaDe.set(clave, grupo.persona.key)
    }
  }

  /**
   * El interruptor solo aparece cuando hay a quién repartir. `personas` siempre
   * trae a la familia, así que con una sola persona más la lista agrupada sería
   * la misma con un rótulo de adorno encima.
   */
  const mereceEje = personas.length > 2

  const todoVacio = conAlgo.length === 0

  /**
   * Deslizar hasta el día elegido cuando cambia.
   *
   * Se salta el primer render a propósito: al entrar, el día elegido es hoy y
   * hoy ya está arriba del todo, así que animar el salto sería mover la pantalla
   * nada más abrirla. Y si el día no tiene nada no se pinta ninguna fila: no hay
   * a dónde ir, y la rejilla ya lo deja marcado.
   *
   * **`nearest` y no `center`** (13-09-2026): se mueve lo justo para que la fila
   * entre, y si ya se ve no se mueve nada. Centrarla obligaba a desplazar la
   * página aunque estuviera delante, y como la lista es más larga que el mes, el
   * centro de una fila de fin de mes cae tan abajo que el mes se iba de la
   * pantalla: a 1440 px, elegir el 30 de junio dejaba la rejilla 299 px por
   * encima del borde. Deslizar hasta un día no puede costar perder de vista el
   * calendario desde el que se ha elegido.
   */
  const primerRender = useRef(true)
  useEffect(() => {
    if (primerRender.current) { primerRender.current = false; return }
    if (!focusDay) return
    document
      .getElementById(idDeDia(focusDay))
      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [focusDay])

  const buscando = !!buscador && buscador.valor.trim().length > 0
  const coincidencias = buscador?.coincidencias ?? []

  return (
    <div className="flex-1 space-y-4 px-4 pt-4 lg:px-0 lg:pt-0">
      {/* **El buscador y el eje, en la misma línea** (28-08-2026). Eran dos
          bandas apiladas encima de la lista, cada una a todo el ancho y con su
          aire, para dos controles que caben de sobra en una: en el móvil se
          comían la primera fila de la agenda antes de empezar a leer.

          El buscador se lleva el espacio que quede y las pastillas van a la
          derecha, con su tamaño. Cuando falta uno de los dos —con pocos eventos
          no hay buscador, y buscando no se pinta el eje— el que queda se coloca
          igual: las pastillas se van a la derecha con `ml-auto`. */}
      {(buscador || (mereceEje && !buscando && !todoVacio)) && (
        <div className="flex items-center gap-2">
          {buscador && (
            <SearchField
              value={buscador.valor}
              onChange={buscador.onChange}
              // Corto a propósito: compartiendo la línea con las pastillas del
              // eje, el campo se queda en unos 250 px y "Buscar en todo el
              // calendario…" se cortaba a media palabra —"Buscar en todo el
              // ca"—. Que la búsqueda mira **todo** el calendario, pasado
              // incluido, lo dice el rótulo de los resultados.
              placeholder={t.agenda.buscar}
              ariaLabel={t.agenda.buscarEnElCalendario}
              className="min-w-0 flex-1"
            />
          )}

          {/* El interruptor del eje. Va aquí y no en la cabecera del calendario
              porque es de la lista y solo de la lista: la rejilla del mes y el eje
              de horas se agrupan por días y no tienen otra forma de agruparse.
              Buscando no se pinta —una búsqueda ya trae lo suyo ordenado por fecha—
              ni con la lista vacía, donde no hay nada que repartir.

              Dos pastillas y no un botón que dice lo contrario de lo que se ve:
              "Agrupar por persona" en pantalla mientras la lista va por días se lee
              como el estado, no como la acción. Aquí lo blanco es lo que hay. */}
          {mereceEje && !buscando && !todoVacio && (
            <div className="ml-auto flex flex-shrink-0 gap-1 rounded-2xl bg-surface p-1">
              {([['dia', t.agenda.ejes.dia], ['persona', t.agenda.ejes.persona]] as const).map(([valor, texto]) => (
                <button
                  key={valor}
                  type="button"
                  onClick={() => setEje(valor)}
                  aria-pressed={eje === valor}
                  className={`inline-flex min-h-11 items-center rounded-xl px-2.5 text-xs font-bold transition-colors ${
                    eje === valor ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
                  }`}
                >
                  {texto}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Buscando se enseña el calendario entero, pasado incluido: "¿cuándo fue
          la revisión?" es una pregunta sobre lo que ya ocurrió, y el tramo que
          se pinta empieza hoy. Cada resultado lleva su fecha completa porque ya
          no hay columna de día que lo sitúe. */}
      {buscando ? (
        <section className="space-y-2">
          <h2 className={ROTULO}>
            {t.agenda.resultados(coincidencias.length)}
          </h2>
          {coincidencias.length === 0 ? (
            <div className={TARJETA}>
              <EmptyState
                emoji="🔍"
                title={t.agenda.sinCoincidencias}
                description={t.agenda.ningunEventoCon(buscador!.valor.trim())}
              />
            </div>
          ) : (
            <div className={TARJETA}>
              <ul className="divide-y divide-hairline">
                {coincidencias.map(event => (
                  <li key={event.id} className="px-2 py-1.5">
                    <p className="px-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">
                      {capitalize(format(parseISO(event.start_at), t.formatos.resultado, { locale }))}
                    </p>
                    <EventRow event={event} kids={kids} members={members} onEdit={onEdit} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      ) : todoVacio ? (
        /* Un solo vacío: cuarenta y cinco días por delante sin nada. */
        <button
          onClick={() => onAdd(rangeStart)}
          className={`w-full text-left transition-colors hover:border-primary-strong ${TARJETA}`}
        >
          {/* La invitación no va de descripción sino de acción: la tarjeta
              entera es un botón y sin nada que lo diga se lee como un hueco.
              Es lo único que se salva de los textos explicativos que se fueron
              el 09-09-2026, y se salva porque no explica, llama. */}
          <EmptyState
            emoji="✨"
            title={t.agenda.sinPlanes}
            action={<span className="text-sm font-semibold text-primary-strong">{t.apuntarAlgo}</span>}
          />
        </button>
      ) : eje === 'persona' ? (
        /* **La misma lista con el rótulo cambiado de sitio.** Arriba la persona
           y debajo sus días, con las filas de siempre: el día a la izquierda y
           lo suyo a la derecha, ya sin repetir su nombre en cada línea. Lo que
           es de toda la casa va en su propio grupo, "Familia", y el primero: no
           es de nadie en particular pero afecta a todos, y colgarlo del último
           sería esconder la cena de los abuelos debajo del pequeño. */
        <section aria-label={t.agenda.porPersona} className="space-y-4">
          {gruposPersona.map(grupo => (
            <section key={grupo.persona.key} aria-label={grupo.persona.name} className="space-y-2">
              {/* El nombre sobre su color, como en la fila del evento y en la
                  celda del mes. Un punto al lado del nombre volvería a ser lo
                  que se quitó en agosto: dos cosas que mirar para decir una. */}
              <h2 className="px-1">
                <span
                  className="etiqueta-persona inline-block max-w-full px-1.5 py-0.5 text-xs uppercase tracking-wide"
                  style={{ backgroundColor: fondoDePersona(grupo.persona.color) }}
                >
                  {grupo.persona.name}
                </span>
              </h2>
              <div className={TARJETA}>
                <ul className="divide-y divide-hairline">
                  {grupo.dias.map((dia, i) => (
                    <FilaDia
                      key={dia.day.toISOString()}
                      day={dia.day}
                      events={dia.events}
                      tasks={dia.tasks}
                      kids={kids}
                      members={members}
                      hoyStr={hoyStr}
                      onEdit={onEdit}
                      onAdd={onAdd}
                      onToggleTask={onToggleTask}
                      mostrarPersona={false}
                      mostrarMes={i === 0 || !isSameMonth(dia.day, grupo.dias[i - 1].day)}
                      ancla={anclaDe.get(getLocalDateString(dia.day)) === grupo.persona.key}
                    />
                  ))}
                </ul>
              </div>
            </section>
          ))}
        </section>
      ) : (
        /* **Una lista continua y nada más**: la vista Programación de Google
           Calendar (25-08-2026). Cada tramo es una sección con su rótulo y,
           dentro, una fila por día con algo. Lo que se fue con este cambio: la
           tira de siete días de arriba —el segundo navegador de la pantalla— y
           la tarjeta del día elegido, que repetía como bloque lo que la lista ya
           dice como fila. De siete bandas apiladas a dos: cabecera y lista. */
        <section aria-label={t.agenda.nombre} className="space-y-4">
          {tramos.map(tramo => (
            /* El nombre accesible repite el rótulo visible a propósito: nombra el
               bloque mejor que un genérico y es el asidero de los tests, que
               antes buscaban un "Próximos días" sin título a la vista. */
            <section key={tramo.titulo} aria-label={tramo.titulo} className="space-y-2">
              <h2 className={ROTULO}>{tramo.titulo}</h2>
              {/* Una fila por día dentro de una sola tarjeta: fecha a la
                  izquierda y lo que hay a la derecha. Una tarjeta por día decía
                  la fecha dos veces y gastaba una línea en contar los eventos
                  que ya se ven debajo. */}
              <div className={TARJETA}>
                <ul className="divide-y divide-hairline">
                  {tramo.dias.map(group => (
                    <FilaDia
                      key={group.day.toISOString()}
                      day={group.day}
                      events={group.events}
                      tasks={group.tasks}
                      kids={kids}
                      members={members}
                      hoyStr={hoyStr}
                      onEdit={onEdit}
                      onAdd={onAdd}
                      onToggleTask={onToggleTask}
                    />
                  ))}
                </ul>
              </div>
            </section>
          ))}
        </section>
      )}
    </div>
  )
}
