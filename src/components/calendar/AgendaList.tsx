'use client'

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'

import { format, isSameMonth, isToday, parseISO } from 'date-fns'
import { Droplet } from 'lucide-react'
import { EmptyState } from '@/components/ui/EmptyState'
import { SearchField } from '@/components/ui/SearchField'
import type { Event, Child, FamilyMember, Task } from '@/types'
import { agruparAusenciasPorPersona, agruparPorPersona, ausenciasDeLaAgenda, conDiaVacio, destinoEnLaAgenda, diasConAgenda, tramoDeAgenda } from '@/lib/agenda'
import { buildAssignees, coloresDelPlan, fondoDePersona, fondoDePersonaApagado, resolveAssignee } from '@/lib/assignees'
import { getLocalDateString, parseLocalDate } from '@/lib/date-utils'
import type { CoincidenciaDeAgenda } from '@/lib/selectors'
import { eventoYaPasado, isHoliday } from '@/lib/events'
import { capitalize } from '@/lib/text'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { cuandoLlueve, SIN_HORAS, SIN_TIEMPO, TRAMOS_QUE_SE_DICEN, type TiempoDeLaHora, type TiempoDelDia, type TiempoPorDia, type TiempoPorHora } from '@/lib/tiempo'
import { lluviaDelPlan, type LluviaDelPlan } from '@/lib/timeline'
import { ChipTiempo } from './ChipTiempo'
import { DayTasks } from './DayTasks'
import { AusenciasDePersona, FilaAusencia } from './FilaAusencia'

/**
 * La agenda: una lista continua de los días con algo, en tramos (o agrupada por
 * persona), desde `desde`. También es lo que se enseña al buscar: una búsqueda
 * atraviesa todo el calendario, pasado incluido.
 */

interface AgendaListProps {
  /**
   * Día en el que arranca la lista: **hoy** mientras se mire el mes de hoy, y el **día
   * 1 del mes que se mire** en cualquier otro. Lo decide `CalendarView`
   * (`desdeAgenda`). Elegir un día no mueve el ancla: para eso está `focusDay`.
   */
  desde: Date
  /** Día al que deslizarse cuando cambia: tocar un día en el mes desliza la lista hasta él en vez de reencuadrarla. */
  focusDay?: Date
  /**
   * **Entrar en la agenda** (vista Agenda del móvil): cambia cada vez que se entra, desde el selector de vista o
   * desde «Ver todo lo que viene» del mes, y entonces la lista coloca la página en `elegido` (ver
   * `destinoEnLaAgenda`). Sin ella, la lista no mueve la página.
   */
  entrada?: number
  /** El día elegido en el calendario: al entrar, la página se coloca en él, o arriba si es hoy. Si no tiene nada, se dice en su sitio. */
  elegido?: Date
  events: Event[]
  kids: Child[]
  members: FamilyMember[]
  /** Tareas pendientes con fecha, para pintarlas en su día junto a los eventos. */
  tasks?: Task[]
  /** El tiempo de cada día, por fecha. Sin él (o sin ciudad) las filas no llevan chip. */
  tiempo?: TiempoPorDia
  /** El tiempo de cada hora (los cuatro primeros días): con él, un plan que cae en un tramo de lluvia lo avisa. */
  tiempoHoras?: TiempoPorHora
  onToggleTask?: (id: string) => void
  /** Abrir una tarea al tocar su título. */
  onEditTask?: (task: Task) => void
  /** Buscador de eventos. Sin él, la agenda se comporta como siempre. */
  buscador?: {
    valor: string
    onChange: (valor: string) => void
    /** Coincidencias en TODO el calendario, no solo en el tramo pintado: planes y tareas pendientes con fecha. */
    coincidencias: CoincidenciaDeAgenda[]
  }
  onEdit: (event: Event) => void
  onAdd: (day?: Date) => void
}

/** El ancla de cada día en el DOM, para poder deslizarse hasta él desde el mes. */
function idDeDia(day: Date): string {
  return `dia-${getLocalDateString(day)}`
}

/**
 * Una fila de la lista: la hora, el título y de quién es. Se exporta para el panel
 * del día de la vista Mes en móvil (`DayPanel`): el mismo evento no puede pintarse de
 * dos maneras a dos dedos de distancia.
 *
 * Lo que no es de nadie dice **"Familia"** en una etiqueta **neutra**, la misma para todos
 * los planes de la casa (27-12-2026): pintada con el color de cada plan, «Familia» salía en
 * amarillo, en verde o en melocotón según el plan. El color propio del plan va en un punto
 * junto al título, y solo cuando dice algo que la etiqueta no dice (`coloresDelPlan`).
 * `mostrarPersona` apaga la etiqueta cuando la lista va agrupada por persona: el nombre ya
 * está en el rótulo.
 *
 * `lluvia` (27-12-2026): el plan cae en un tramo de lluvia del día (`lluviaDelPlan`, solo con las horas
 * del día: la probabilidad del día no dice a qué hora llueve). Lo dice **debajo del título**, en pequeño y en
 * el azul de la lluvia, y no a su lado: el título, la hora y de quién es se siguen leyendo enteros. Dice
 * **cuánto y cuándo**: la probabilidad de la hora en que empieza el plan («· 57 % a las 18:30») o, si la lluvia
 * llega con el plan ya empezado, el trozo que cae en ella («de 17 a 18 h · hasta 57 %»).
 */
export function EventRow({ event, kids, members, onEdit, mostrarPersona = true, lluvia = null }: { event: Event; kids: Child[]; members: FamilyMember[]; onEdit: (event: Event) => void; mostrarPersona?: boolean; lluvia?: LluviaDelPlan | null }) {
  const t = useT()
  const asignado = resolveAssignee(event, members, kids)
  // Un festivo no es de nadie: ni lleva el amarillo de "Familia" —que lo
  // confundiría con algo de toda la casa— ni dice un nombre. Dice lo que es.
  const festivo = isHoliday(event)
  const { etiqueta, marca } = festivo ? { etiqueta: null, marca: null } : coloresDelPlan(event, members, kids)
  const hora = event.all_day ? t.calendario.todoElDia : format(parseISO(event.start_at), 'HH:mm')
  const quien = festivo ? t.calendario.festivo : asignado?.name ?? t.comun.familia
  // Lo que ya ha pasado se apaga: color de la persona más suave y título en gris. **No**
  // se baja la opacidad de la fila entera: se comía el contraste (`muted` da 4,8:1).
  const pasado = eventoYaPasado(event, new Date())

  return (
    <button
      type="button"
      onClick={() => onEdit(event)}
      title={`${event.title} · ${quien}`}
      data-pasado={pasado ? 'true' : undefined}
      className="flex min-h-11 w-full items-baseline gap-2 rounded-lg px-1.5 py-2.5 text-left transition-colors hover:bg-canvas"
    >
      <span className="w-10 flex-shrink-0 text-xs font-bold leading-snug text-muted tabular-nums">{hora}</span>
      {/* **Hasta dos líneas, también en escritorio** (27-12-2026): el título manda sobre la etiqueta, que es la que
          cede (`max-w`). En la columna de la agenda de escritorio iba en una línea y «Renovar el seguro del coche»
          se quedaba en «Renovar el s…». */}
      <span className={`min-w-0 flex-1 ${pasado ? 'text-muted' : 'text-ink'}`}>
        <span className="block text-sm font-semibold leading-snug line-clamp-2 wrap-anywhere">
          {marca && (
            <span
              aria-hidden
              data-marca-plan
              className={`mr-1.5 inline-block h-2 w-2 rounded-full align-[1px] ${pasado ? 'opacity-50' : ''}`}
              style={{ backgroundColor: marca }}
            />
          )}
          {event.title}
        </span>
        {lluvia && (
          <span data-posible-lluvia className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-lluvia-strong">
            <Droplet size={10} strokeWidth={0} aria-hidden className="flex-shrink-0 fill-current" />
            {lluvia.tipo === 'a-la-hora'
              ? t.calendario.tiempo.lluviaALaHora(lluvia.lluvia, hora)
              : t.calendario.tiempo.lluviaEnLaFranja(
                cuandoLlueve({ tipo: lluvia.tramos.length > TRAMOS_QUE_SE_DICEN ? 'intermitente' : 'tramos', tramos: lluvia.tramos, maxima: lluvia.maxima }, t.calendario.tiempo)!,
                lluvia.maxima,
              )}
          </span>
        )}
      </span>
      {mostrarPersona && (
        <span
          className={`etiqueta-persona max-w-[4.5rem] flex-shrink-0 px-1 py-px text-[11px] ${etiqueta ? '' : 'bg-surface'}`}
          style={etiqueta ? { backgroundColor: pasado ? fondoDePersonaApagado(etiqueta) : fondoDePersona(etiqueta) } : undefined}
        >
          {quien}
        </span>
      )}
    </button>
  )
}

/** Dónde queda el día elegido al entrar en la agenda: bajo la cabecera fija de la app (56 px) y 8 de aire. */
const TECHO_AL_ENTRAR = 56 + 8

const TARJETA = 'overflow-hidden rounded-2xl border border-line bg-white shadow-sm'
const ROTULO = 'px-1 text-xs font-bold uppercase tracking-widest text-muted'


/**
 * Un día de la lista: **la fecha y el tiempo encima, y lo que hay debajo** (27-12-2026). La usan los **dos ejes**
 * de la agenda (por días, los tramos; por persona, cada persona con lo suyo); solo cambia el rótulo de encima.
 *
 * Fue una columna a la izquierda: 44 px sin tiempo y 112 con él (`17 MIÉ ☀️ 18/14°`), que se le quitaban al
 * título de cada plan y de cada tarea. A 390 px, con ciudad, «Llamar al seguro del coche» se quedaba en «Llamar
 * al segur…». Encima de su grupo, la fecha no le quita ancho a nadie y los títulos empiezan todos en el mismo sitio.
 */
function FilaDia({ day, events, tasks, tiempo, horas, kids, members, hoyStr, onEdit, onAdd, onToggleTask, onEditTask, mostrarPersona = true, mostrarMes = false, ancla = true }: {
  day: Date
  events: Event[]
  tasks: Task[]
  /** El tiempo de ese día, para el chip que va **a la derecha** de la fecha, en su misma fila. */
  tiempo?: TiempoDelDia
  /** Sus horas, si se tienen: para decir qué planes caen en un tramo de lluvia. */
  horas?: TiempoDeLaHora[]
  kids: Child[]
  members: FamilyMember[]
  hoyStr: string
  onEdit: (event: Event) => void
  /** Apuntar algo ese día, con doble clic en la fecha. */
  onAdd?: (day: Date) => void
  onToggleTask?: (id: string) => void
  onEditTask?: (task: Task) => void
  mostrarPersona?: boolean
  mostrarMes?: boolean
  /**
   * Si esta fila es el destino al que se desliza el mes. Agrupando por persona un
   * mismo día sale en varias filas y dos `id` iguales dejan el salto a merced del
   * navegador: el ancla se la queda la primera aparición.
   */
  ancla?: boolean
}) {
  const t = useT().calendario
  const locale = localeDeFechas(useIdioma())
  const dayLabel = capitalize(format(day, t.formatos.dia, { locale }))
  // Hoy se marca en la fecha y no en el rótulo (que ya dice "Hoy"): es donde lo marca
  // Google y donde lo busca el ojo. Con el salmón de «hoy» de toda la app.
  const hoy = isToday(day)

  return (
    <li id={ancla ? idDeDia(day) : undefined} className="px-2 pb-1.5 pt-2.5">
      {/* La fecha **no es un botón**: en una lista continua no lleva a ninguna parte y
          anunciarse como "Ver 6 de septiembre" prometería un salto. Apunta algo ese día
          con **doble clic**, como la celda del mes; teclado y lector usan el `+` de la
          cabecera. `touch-manipulation` apaga el zoom por doble toque, que se comería
          el gesto en el móvil. */}
      <time
        dateTime={getLocalDateString(day)}
        onDoubleClick={() => onAdd?.(day)}
        className={`flex touch-manipulation items-center gap-2 px-1.5 pb-0.5 ${hoy ? 'text-hoy-strong' : 'text-ink'}`}
      >
        {/* La fecha entera, solo para quien escucha: a la vista dice "13 JUE" y a oídas se
            leía "trece jueves". */}
        <span className="sr-only">{dayLabel}</span>
        <span className={`flex items-baseline gap-1 rounded-md ${hoy ? 'bg-hoy px-1.5 py-0.5 -mx-1.5' : ''}`}>
          <span className="text-sm font-black leading-none" aria-hidden>{format(day, 'd')}</span>
          <span
            aria-hidden
            className={`text-xs font-bold uppercase leading-none ${hoy ? 'text-hoy-strong' : 'text-muted'}`}
          >
            {format(day, 'EEE', { locale })}
          </span>
          {mostrarMes && (
            <span aria-hidden className="text-xs font-bold uppercase leading-none text-muted">
              {format(day, 'MMM', { locale })}
            </span>
          )}
        </span>
        {/* El dibujo y las dos temperaturas, `máx/mín°`. El detalle completo va en su `aria-label`/`title`
            y en el panel del día. */}
        <ChipTiempo dia={tiempo} forma="corto" />
      </time>

      <div className="min-w-0">
        {/* El día elegido sin nada (`conDiaVacio`): se dice, y debajo sigue lo siguiente. */}
        {events.length === 0 && tasks.length === 0 && (
          <p data-dia-sin-nada className="px-1.5 py-2.5 text-sm text-muted">{t.agenda.diaSinNada}</p>
        )}
        {events.map(event => (
          <EventRow key={event.id} event={event} kids={kids} members={members} onEdit={onEdit} mostrarPersona={mostrarPersona} lluvia={lluviaDelPlan(event, getLocalDateString(day), horas)} />
        ))}
        {onToggleTask && (
          <DayTasks
            tasks={tasks}
            kids={kids}
            members={members}
            hoy={hoyStr}
            onToggle={onToggleTask}
            onEdit={onEditTask}
            mostrarPersona={mostrarPersona}
          />
        )}
      </div>
    </li>
  )
}

export function AgendaList({ desde, focusDay, entrada, elegido, events, kids, members, tasks = [], tiempo = SIN_TIEMPO, tiempoHoras = SIN_HORAS, onToggleTask, onEditTask, buscador, onEdit, onAdd }: AgendaListProps) {
  /**
   * **El eje de la lista**: por días, o por persona ("¿qué hay el jueves?" y "¿qué
   * lleva cada uno?"). Es la misma lista y el mismo tramo de cuarenta y cinco días;
   * solo cambia el rótulo. No se recuerda entre visitas, como la vista del calendario.
   */
  const [eje, setEje] = useState<'dia' | 'persona'>('dia')
  const t = useT().calendario
  const tc = useT().comun
  const locale = localeDeFechas(useIdioma())
  const hoy = new Date()
  const hoyStr = getLocalDateString(hoy)
  const diasConAlgo = diasConAgenda(desde, hoy, events, tasks)
  /** Adónde va la página al entrar en la agenda. Un día elegido sin nada se pinta igual, con una fila que lo dice. */
  const destino = elegido ? destinoEnLaAgenda(elegido, desde, hoy, diasConAlgo) : null
  const dias = destino?.tipo === 'vacio' ? conDiaVacio(diasConAlgo, destino.dia) : diasConAlgo
  /** Quien falta en esos días, cada periodo una vez: va en su bloque, encima de los días (por persona, en su grupo). */
  const ausencias = ausenciasDeLaAgenda(desde, events)

  // Los días y los tramos ya vienen en orden: agrupar es acumular seguido, y en cuanto
  // cambia el rótulo empieza tramo nuevo.
  const tramos: { titulo: string; dias: typeof dias }[] = []
  for (const grupo of dias) {
    const titulo = tramoDeAgenda(grupo.day, desde, hoy, t, locale)
    const ultimo = tramos[tramos.length - 1]
    if (ultimo && ultimo.titulo === titulo) ultimo.dias.push(grupo)
    else tramos.push({ titulo, dias: [grupo] })
  }

  /**
   * Las personas de la casa con lo suyo, en el orden de siempre: familia,
   * adultos, hijos. Quien no tiene nada en el tramo no sale.
   */
  const personas = buildAssignees(members, kids, tc.familia)
  const diasPorPersona = agruparPorPersona(dias, personas)
  const ausenciasPorPersona = agruparAusenciasPorPersona(ausencias, personas)
  /** Cada persona con sus ausencias **y** sus días; sale también quien solo tiene una ausencia. */
  const gruposPersona = personas
    .map(persona => ({
      persona,
      ausencias: ausenciasPorPersona.find(g => g.persona.key === persona.key)?.ausencias ?? [],
      dias: diasPorPersona.find(g => g.persona.key === persona.key)?.dias ?? [],
    }))
    .filter(grupo => grupo.ausencias.length > 0 || grupo.dias.length > 0)

  /**
   * Qué fila se queda el ancla de cada día: agrupando por persona un día sale bajo
   * cada uno de los que tienen algo, y el salto desde el mes va por `id`; se lo
   * lleva la primera aparición.
   */
  const anclaDe = new Map<string, string>()
  for (const grupo of gruposPersona) {
    for (const dia of grupo.dias) {
      const clave = getLocalDateString(dia.day)
      if (!anclaDe.has(clave)) anclaDe.set(clave, grupo.persona.key)
    }
  }

  /** El interruptor solo aparece cuando hay a quién repartir (`personas` siempre trae a la familia). */
  const mereceEje = personas.length > 2

  const todoVacio = diasConAlgo.length === 0 && ausencias.length === 0

  /**
   * Deslizar hasta el día elegido cuando cambia. Se salta el primer render (hoy ya
   * está arriba del todo) y, si el día no tiene fila, no hay a dónde ir.
   *
   * **`nearest` y no `center`**: se mueve lo justo para que la fila entre. Centrarla
   * desplazaba la página y, al ser la lista más larga que el mes, una fila de fin de
   * mes sacaba la rejilla de la pantalla.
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

  /**
   * **Al entrar en la agenda, la página se coloca en el día elegido** (27-12-2026). Hasta entonces conservaba el
   * desplazamiento de la vista anterior: Semana baja hasta la hora actual, y la lista aparecía empezada varios
   * días más tarde. Con hoy elegido, o buscando, o con el día fuera de la lista, va **arriba del todo**: la
   * cabecera, el `+`, el buscador y el primer tramo. Con otro día, su fila va **justo debajo de la cabecera fija**
   * (56 px, más un respiro), y con su rótulo si es la primera de su tramo.
   *
   * Antes de pintar (`useLayoutEffect`), para que no se vea un instante la posición vieja, y sin animación: es
   * entrar en una pantalla, no deslizarse por ella. Solo en el móvil: en escritorio no hay vista Agenda y lo que
   * se desplaza es `main`, no la ventana.
   */
  const colocar = useEffectEvent(() => {
    const arriba = () => window.scrollTo({ top: 0, behavior: 'instant' })
    if (buscando || !destino || destino.tipo === 'arriba') return arriba()
    const fila = document.getElementById(idDeDia(destino.dia))
    if (!fila) return arriba()
    const bloque = fila.previousElementSibling ? fila : (fila.closest('section') ?? fila)
    window.scrollBy({ top: bloque.getBoundingClientRect().top - TECHO_AL_ENTRAR, behavior: 'instant' })
  })
  useLayoutEffect(() => {
    if (entrada) colocar()
  }, [entrada])

  return (
    <div className="flex-1 space-y-4 px-4 pt-4 lg:px-0 lg:pt-0">
      {/* **El buscador y el eje, en la misma línea**: dos bandas apiladas se comían la
          primera fila de la agenda en el móvil. El buscador se lleva el espacio que
          quede y las pastillas van a la derecha (`ml-auto`), también cuando falta uno. */}
      {(buscador || (mereceEje && !buscando && !todoVacio)) && (
        <div className="flex items-center gap-2">
          {buscador && (
            <SearchField
              value={buscador.valor}
              onChange={buscador.onChange}
              // Corto a propósito: con las pastillas en la misma línea el campo queda en
              // unos 250 px y "Buscar en todo el calendario…" se cortaba. Que mira **todo**
              // el calendario lo dice el rótulo de los resultados.
              placeholder={t.agenda.buscar}
              ariaLabel={t.agenda.buscarEnElCalendario}
              className="min-w-0 flex-1"
            />
          )}

          {/* El interruptor del eje. Va aquí y no en la cabecera del calendario porque es
              de la lista y solo de ella. Buscando no se pinta (una búsqueda ya viene
              ordenada por fecha) ni con la lista vacía.

              Dos pastillas y no un botón que dice lo contrario de lo que se ve:
              "Agrupar por persona" mientras la lista va por días se lee como el estado,
              no como la acción. Aquí lo blanco es lo que hay. */}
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

      {/* Buscando se enseña el calendario entero, pasado incluido (el tramo pintado
          empieza hoy). Cada resultado lleva su fecha completa: no hay columna de día. */}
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
                {/* Cada resultado dice **qué es** junto a su fecha: un plan se abre, una tarea se marca
                    con su casilla o se abre tocando el título, igual que en su día de la agenda. */}
                {coincidencias.map(c => (
                  <li key={c.tipo === 'tarea' ? c.task.id : c.event.id} data-resultado={c.tipo} className="px-2 py-1.5">
                    <p className="px-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">
                      {capitalize(format(c.tipo === 'tarea' ? parseLocalDate(c.fecha) : parseISO(c.event.start_at), t.formatos.resultado, { locale }))}
                      {' · '}{c.tipo === 'plan' ? t.agenda.tipoPlan : c.tipo === 'ausencia' ? t.agenda.tipoAusencia : t.agenda.tipoTarea}
                    </p>
                    {c.tipo === 'plan' ? (
                      <EventRow event={c.event} kids={kids} members={members} onEdit={onEdit} />
                    ) : c.tipo === 'ausencia' ? (
                      <FilaAusencia event={c.event} kids={kids} members={members} onEdit={onEdit} />
                    ) : onToggleTask ? (
                      <DayTasks tasks={[c.task]} kids={kids} members={members} hoy={hoyStr} onToggle={onToggleTask} onEdit={onEditTask} plegable={false} />
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      ) : todoVacio ? (
        /* Un solo vacío: cuarenta y cinco días por delante sin nada. */
        <button
          onClick={() => onAdd(desde)}
          className={`w-full text-left transition-colors hover:border-primary-strong ${TARJETA}`}
        >
          {/* La invitación no explica, llama: la tarjeta entera es un botón y sin algo que
              lo diga se lee como un hueco. */}
          <EmptyState
            emoji="✨"
            title={t.agenda.sinPlanes}
            action={<span className="text-sm font-semibold text-primary-strong">{t.apuntarAlgo}</span>}
          />
        </button>
      ) : eje === 'persona' ? (
        /* **La misma lista con el rótulo cambiado de sitio**: arriba la persona y debajo sus
           días, sin repetir su nombre en cada línea. Lo de toda la casa va en su propio
           grupo, "Familia", y el primero. */
        <section aria-label={t.agenda.porPersona} className="space-y-4">
          {gruposPersona.map(grupo => (
            <section key={grupo.persona.key} aria-label={grupo.persona.name} className="space-y-2">
              {/* El nombre sobre su color, como en la fila del evento y en la celda del mes
                  (un punto al lado volvería a ser dos cosas que mirar para decir una). **«Familia» va
                  sobre el gris neutro**, el mismo que su etiqueta en «Por día» (27-12-2026): el amarillo
                  de la familia se confundía con el color de un plan, que va en su marca aparte. */}
              <h2 className="px-1">
                <span
                  data-persona={grupo.persona.key}
                  className={`etiqueta-persona inline-block max-w-full px-1.5 py-0.5 text-xs uppercase tracking-wide ${
                    grupo.persona.key === 'familia' ? 'bg-surface' : ''
                  }`}
                  style={grupo.persona.key === 'familia' ? undefined : { backgroundColor: fondoDePersona(grupo.persona.color) }}
                >
                  {grupo.persona.name}
                </span>
              </h2>
              <div className={TARJETA}>
                <ul className="divide-y divide-hairline">
                  {/* Sus ausencias primero, cada una una vez, en pastillas y sin repetir su nombre: ya está en el rótulo. */}
                  {grupo.ausencias.length > 0 && (
                    <li className="px-2 py-1">
                      <AusenciasDePersona persona={grupo.persona} ausencias={grupo.ausencias} onEdit={onEdit} conNombre={false} />
                    </li>
                  )}
                  {grupo.dias.map((dia, i) => (
                    <FilaDia
                      key={dia.day.toISOString()}
                      day={dia.day}
                      events={dia.events}
                      tasks={dia.tasks}
                      tiempo={tiempo[getLocalDateString(dia.day)]}
                      horas={tiempoHoras[getLocalDateString(dia.day)]}
                      kids={kids}
                      members={members}
                      hoyStr={hoyStr}
                      onEdit={onEdit}
                      onAdd={onAdd}
                      onToggleTask={onToggleTask}
                      onEditTask={onEditTask}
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
        /* **Una lista continua y nada más** (la vista Programación de Google Calendar):
           cada tramo es una sección con su rótulo y, dentro, una fila por día con algo. */
        <section aria-label={t.agenda.nombre} className="space-y-4">
          {/* **Quien falta, en un bloque y antes que los días** (27-12-2026): cada periodo una vez, con sus fechas,
              y la pastilla abre la ausencia. Iban en la lista como un plan más de cada día —o no iban—, y unas
              vacaciones de una semana no se veían de un vistazo. **Una línea por persona** desde el 28-12-2026, con
              el título del bloque de debajo del mes: una fila por periodo repetía el nombre en cada descanso. */}
          {ausencias.length > 0 && (
            <section aria-label={t.ausencias.titulo} data-bloque-ausencias className="space-y-2">
              <h2 className={ROTULO}>{t.ausencias.titulo}</h2>
              <div className={`${TARJETA} px-2 py-1`}>
                <ul>
                  {ausenciasPorPersona.map(grupo => (
                    <li key={grupo.persona.key} className="py-0.5">
                      <AusenciasDePersona persona={grupo.persona} ausencias={grupo.ausencias} onEdit={onEdit} />
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}
          {tramos.map(tramo => (
            /* El nombre accesible repite el rótulo visible a propósito: nombra el bloque mejor
               que un genérico y es el asidero de los tests. */
            <section key={tramo.titulo} aria-label={tramo.titulo} className="space-y-2">
              <h2 className={ROTULO}>{tramo.titulo}</h2>
              {/* Una fila por día dentro de una sola tarjeta: una tarjeta por día repetía la
                  fecha y gastaba una línea en contar los eventos. */}
              <div className={TARJETA}>
                <ul className="divide-y divide-hairline">
                  {tramo.dias.map(group => (
                    <FilaDia
                      key={group.day.toISOString()}
                      day={group.day}
                      events={group.events}
                      tasks={group.tasks}
                      tiempo={tiempo[getLocalDateString(group.day)]}
                      horas={tiempoHoras[getLocalDateString(group.day)]}
                      kids={kids}
                      members={members}
                      hoyStr={hoyStr}
                      onEdit={onEdit}
                      onAdd={onAdd}
                      onToggleTask={onToggleTask}
                      onEditTask={onEditTask}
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
