'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  addDays,
  addWeeks,
  addMonths,
  endOfMonth,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfDay,
  startOfMonth,
} from 'date-fns'
import { ChevronRight } from 'lucide-react'
import { capitalize } from '@/lib/text'
import { useStore } from '@/lib/store-context'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { fechaDeFuera, getLocalDateString } from '@/lib/date-utils'
import { selectAgendaMatches, selectPendingTasks, selectTareasDelDia, selectVisibleAbsences, selectVisibleBirthdays } from '@/lib/selectors'
import { MINIMO_PARA_BUSCAR } from '@/lib/constants'
import { isBirthday } from '@/lib/events'
import { resolveAssignee } from '@/lib/assignees'
import { partirEventosDelDia } from '@/lib/timeline'
import { CalendarHeader, type VistaCalendario } from './CalendarHeader'
import { Timeline } from './Timeline'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useTiempo } from '@/hooks/useTiempo'
import { lugarDeLaFamilia } from '@/lib/tiempo'
import { useSwipe } from '@/hooks/useSwipe'
import { MonthGrid } from './MonthGrid'
import { Availability } from './Availability'
import { Birthdays } from './Birthdays'
import { AgendaList } from './AgendaList'
import { DayPanel } from './DayPanel'
import { EventSheet } from './EventSheet'
import { DayTasks } from './DayTasks'
import { TiempoDelDiaSheet } from './TiempoDelDiaSheet'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { useTareaAMano } from '@/components/tasks/useTareaAMano'
import { Card } from '@/components/ui/Card'
import type { Event, EventDraft } from '@/types'

/**
 * El calendario: mes como mapa y agenda como lista. Móvil y escritorio abren en Mes;
 * en móvil se añade la pestaña Agenda y en escritorio la agenda va al lado del mes
 * (a partir de 1400 px) o debajo.
 */
export function CalendarView() {
  const { family, kids, members, allEvents, tasks, createEvent, createEventSeries, createYearlySeries, updateEvent, deleteEvent, deleteEventSeries } = useStore()
  const t = useT().calendario
  const locale = localeDeFechas(useIdioma())
  // Marcar, abrir y apuntar tareas: lo mismo que en Inicio y en Tareas (`useTareaAMano`).
  const tareaAMano = useTareaAMano()
  /** El día cuyas tareas se están mirando, al tocar «2 tareas» en el eje (Día o Semana). */
  const [tareasDelDiaAbiertas, setTareasDelDiaAbiertas] = useState<Date | null>(null)

  const today = new Date()

  /**
   * **Un día pedido por la URL** (`/calendar?dia=2026-06-20`, 27-12-2026): lo usa el enlace del detalle de
   * «Esta semana» en Inicio («Ver el sábado 20 en el calendario») y el «Ver por horas» del tiempo de hoy
   * (`&porHoras=1`). Abre la **vista Día en esa fecha**, en móvil y en escritorio, con el mes y la semana
   * colocados en ella: el `+` propone ese día. Sin el parámetro, o con una fecha que no existe, el
   * calendario abre como siempre (Semana en el móvil, Mes en escritorio). Se lee solo al montar: es por
   * dónde se entra, no un estado que la URL mantenga.
   */
  const params = useSearchParams()
  const [diaPedido] = useState(() => fechaDeFuera(params.get('dia')))
  const inicio = diaPedido ?? today

  // El tiempo de la ciudad de la familia. Sin ciudad, o si el proveedor falla, es un
  // mapa vacío y las vistas se pintan sin chips: nada depende de que llegue.
  const { dias: tiempo, horas: tiempoHoras } = useTiempo(lugarDeLaFamilia(family))

  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(inicio))
  const [selectedDay, setSelectedDay]   = useState(inicio)
  /** Cuántas veces se ha tocado un día en el mes: el detalle se asoma cada vez (ver `DayPanel`). */
  const [eleccion, setEleccion] = useState(0)
  const [sheetOpen, setSheetOpen]       = useState(false)
  const [editingEvent, setEditingEvent] = useState<Event | null>(null)
  /** La hora con la que abre el formulario al pulsar una franja del eje (Día o Semana); vacía en los demás casos. */
  const [horaInicial, setHoraInicial] = useState<string | undefined>(undefined)
  const [busqueda, setBusqueda] = useState('')
  /** Cuántas veces se ha entrado en la vista Agenda: cada entrada coloca la lista en el día elegido (ver `AgendaList`). */
  const [entradaAgenda, setEntradaAgenda] = useState(0)

  /**
   * Qué enseña el calendario: **dos estados y no uno**, porque móvil y escritorio no
   * ofrecen lo mismo (en móvil se añade Agenda) y con uno solo el valor de partida
   * dependería del ancho, que no se sabe en el primer pintado (saltaría al hidratar).
   * **Escritorio abre en Mes y el móvil en Semana**: en el teléfono la pregunta es qué
   * viene estos días, y la rejilla del mes (con su lista debajo) está a un toque.
   */
  const [vistaEscritorio, setVistaEscritorio] = useState<VistaCalendario>(diaPedido ? 'dia' : 'mes')
  const [vistaMovil, setVistaMovil] = useState<VistaCalendario>(diaPedido ? 'dia' : 'semana')
  /**
   * Si el tiempo de cada hora está desplegado en el eje de la vista Día. **Vive aquí y no en `Timeline`**
   * (27-12-2026) porque su botón va en la cabecera pegada, junto a la fecha: al bajar hasta la tarde la
   * línea del tiempo se va con el eje y el botón se iba con ella.
   *
   * **Desplegado de entrada** (28-12-2026): lo que se quiere ver en un día es el tiempo que hace a cada hora,
   * y abría plegado salvo que se llegara con `&porHoras=1`. Se puede plegar, y sigue plegado al pasar de día.
   */
  const [porHoras, setPorHoras] = useState(true)
  /** El día cuyo tiempo se mira en breve, al tocar el tiempo de una columna de la semana. */
  const [tiempoDelDiaAbierto, setTiempoDelDiaAbierto] = useState<Date | null>(null)
  /**
   * El primer día de la semana, **en móvil y en escritorio** (24-12-2026): no es el lunes sino el día
   * que se mira, hoy al abrir. Lo que ya pasó no ocupa columna, y un domingo no enseña un solo día.
   * Escritorio llevaba la semana natural, de lunes a domingo, y pedía lo mismo que el móvil.
   */
  const [inicioSemana, setInicioSemana] = useState(() => startOfDay(inicio))

  /**
   * Lo que el calendario pinta: **los cumpleaños no**, tienen su propio bloque (ver
   * `Birthdays.tsx`). Se filtra una vez y aquí para que rejilla, lista, eje y
   * buscador no puedan discrepar.
   */
  const eventosDeTodos = allEvents.filter(e => !isBirthday(e))

  const eventos = eventosDeTodos
  const cumples = allEvents.filter(isBirthday)

  /**
   * Escritorio y móvil pintan **cosas distintas** (eje de horas contra lista), y
   * esconder una con CSS dejaría las dos en el DOM y duplicaría los `id` por día de
   * la lista.
   */
  const esEscritorio = useMediaQuery('(min-width: 1024px)')
  /**
   * Si el mes y la agenda van **al lado** (mismo corte que `min-[1400px]:` de la
   * rejilla): decide si elegir un día desliza la lista hasta él (ver `focusDay`).
   */
  const dosColumnas = useMediaQuery('(min-width: 1400px)')
  const vista = esEscritorio ? vistaEscritorio : vistaMovil
  const setVista = esEscritorio ? setVistaEscritorio : setVistaMovil
  const vistas: VistaCalendario[] = esEscritorio
    ? ['dia', 'semana', 'mes']
    : ['agenda', 'dia', 'semana', 'mes']
  const conEje = vista === 'dia' || vista === 'semana'

  // Los días que pinta el eje: uno en la vista Día; siete en Semana, **desde el día que se mira**.
  const diasDelEje = vista === 'dia'
    ? [startOfDay(selectedDay)]
    : Array.from({ length: 7 }, (_, i) => addDays(inicioSemana, i))

  function openCreate(day = selectedDay, hora?: number) {
    setSelectedDay(day)
    setHoraInicial(hora === undefined ? undefined : `${String(hora).padStart(2, '0')}:00`)
    setEditingEvent(null)
    setSheetOpen(true)
  }

  function openEdit(event: Event) { setEditingEvent(event); setSheetOpen(true) }

  /** Elegir un día no cambia de vista: solo arrastra el mes si el día es de otro. */
  function selectDay(day: Date) {
    setSelectedDay(day)
    setEleccion(n => n + 1)
    if (!isSameMonth(day, currentMonth)) setCurrentMonth(startOfMonth(day))
  }

  /**
   * Las flechas recorren lo que se esté viendo: un mes, una semana o un día. En las
   * vistas sin eje (Mes y Agenda) es el mes, y mover el mes mueve también la lista de
   * debajo (ver `desdeAgenda`).
   */
  function mover(pasos: number) {
    if (!conEje) return setCurrentMonth(m => addMonths(m, pasos))
    const nuevo = vista === 'dia'
      ? addDays(selectedDay, pasos)
      : addWeeks(selectedDay, pasos)
    if (vista === 'semana') setInicioSemana(addWeeks(inicioSemana, pasos))
    setSelectedDay(nuevo)
    setCurrentMonth(startOfMonth(nuevo))
  }

  /**
   * Cambiar de vista. Al entrar en Semana, la semana arranca en el día elegido (hoy, salvo que se
   * haya tocado otro en el mes), **salvo que ya esté entre los siete que se veían** (27-12-2026):
   * elegir el martes 23 en la semana del 17, ir a Día y volver no puede mover la semana al 23.
   */
  function cambiarVista(nueva: VistaCalendario) {
    const dia = startOfDay(selectedDay)
    if (nueva === 'semana' && (dia < inicioSemana || dia > addDays(inicioSemana, 6))) setInicioSemana(dia)
    if (nueva === 'agenda') setEntradaAgenda(n => n + 1)
    setVista(nueva)
  }

  /**
   * Elegir un día **en la semana** (la tira o la cabecera de su columna). Es una elección
   * explícita: el `+`, el cambio a Día y el mes la usan. Deslizar el eje a lo ancho no elige
   * nada (27-12-2026: con las columnas del 21 al 23 a la vista, el `+` proponía el 17).
   */
  function elegirDiaDelEje(day: Date) {
    setSelectedDay(startOfDay(day))
    if (!isSameMonth(day, currentMonth)) setCurrentMonth(startOfMonth(day))
  }

  function irAnterior() { mover(-1) }
  function irSiguiente() { mover(1) }

  /**
   * El mismo movimiento que las flechas, con el dedo. Se cuelga de la rejilla y no de
   * la pantalla entera (la lista y los bloques de ausencias y cumpleaños no tienen
   * nada que recorrer). El eje de horas tiene el suyo **dentro de `Timeline`**, que
   * es quien sabe dónde está su barra de desplazamiento.
   */
  const desliz = useSwipe(irAnterior, irSiguiente)

  /**
   * Lleva la vista entera a un día: lo elige, coloca el mes y arrastra el tramo que
   * se ve, para que un evento recién creado para otro día se vea.
   */
  function enfocarDia(date: Date) {
    setSelectedDay(date)
    setCurrentMonth(startOfMonth(date))
    // Si el día cae fuera de los siete que se ven, la semana arranca en él.
    const dia = startOfDay(date)
    if (dia < inicioSemana || dia > addDays(inicioSemana, 6)) setInicioSemana(dia)
  }

  async function handleCreate(draft: EventDraft) {
    const event = await createEvent(draft)
    if (!event) return false  // falló: el store ya muestra el motivo
    enfocarDia(parseISO(event.start_at))
    return true
  }

  async function handleCreateSeries(draft: EventDraft, weekdays: number[], endDate: string, everyWeeks?: number) {
    const created = await createEventSeries(draft, weekdays, endDate, everyWeeks)
    if (created.length > 0) enfocarDia(parseISO(created[0].start_at))
    return created.length > 0
  }

  async function handleCreateYearlySeries(draft: EventDraft, endYear: number) {
    const created = await createYearlySeries(draft, endYear)
    if (created.length === 0) return false
    // Se va al mes del primero: un cumpleaños no sale en la lista sino en su bloque,
    // que habla del mes que se mira.
    enfocarDia(parseISO(created[0].start_at))
    return true
  }

  // "Vacaciones y descansos" vive con el mes y habla de él: el mes y no sus seis filas,
  // porque la rejilla no presta días de otros meses y el bloque no puede hablar de un
  // día que no está pintado.
  const ausenciasVisibles = selectVisibleAbsences(
    eventos,
    getLocalDateString(startOfMonth(currentMonth)),
    getLocalDateString(endOfMonth(currentMonth)),
  )

  // Los cumpleaños del mes que se mira, para el bloque de debajo de la rejilla; mismo
  // tramo que las ausencias.
  const cumplesVisibles = selectVisibleBirthdays(
    cumples,
    getLocalDateString(startOfMonth(currentMonth)),
    getLocalDateString(endOfMonth(currentMonth)),
  )

  /**
   * En el mes de hoy la lista arranca **en hoy**, y en cualquier otro, en el **día 1
   * del mes que se mira**: así rejilla y lista no hablan de meses distintos. El ancla
   * no es el día elegido (apuntar algo para dentro de unos días movería la lista y se
   * llevaría lo que viene antes); solo se mueve al cambiar de mes. La lista pinta 45
   * días desde su ancla, y con ella en hoy elegir un día lejano no tenía fila a la
   * que ir.
   */
  const desdeAgenda = isSameMonth(currentMonth, today)
    ? startOfDay(today)
    : startOfMonth(currentMonth)

  // Lo que hay que hacer un día es parte de lo que pasa ese día; lo ya hecho no vuelve
  // aquí (para eso está Tareas).
  const tareasPendientes = selectPendingTasks(tasks)

  // Con cuatro eventos no hay nada que buscar. El buscador mira todo el
  // calendario, no el tramo pintado: lo que se busca suele estar fuera.
  const buscador = eventos.length >= MINIMO_PARA_BUSCAR
    ? { valor: busqueda, onChange: setBusqueda, coincidencias: selectAgendaMatches(eventos, tareasPendientes, busqueda, e => resolveAssignee(e, members, kids)?.name) }
    : undefined
  const buscandoEnAgenda = vista === 'agenda' && !!buscador?.valor.trim()
  const fechaParaApuntar = conEje || isSameMonth(selectedDay, currentMonth) ? selectedDay : desdeAgenda

  // Las tareas de la vista Día cuando ese día no tiene ningún plan con hora: van encima del eje (ver abajo).
  const diaElegido = getLocalDateString(selectedDay)
  const tareasDelDiaSolas = vista === 'dia' && partirEventosDelDia(eventos, diaElegido).conHora.length === 0
    ? selectTareasDelDia(tareasPendientes, diaElegido, getLocalDateString(today))
    : []

  /**
   * Qué dice la cabecera y qué recorren las flechas: el mes, la semana o el día. La
   * semana se escribe como un tramo ("17 – 23 de agosto") y el mes solo se repite si
   * el tramo lo cruza.
   *
   * **En móvil va abreviado** (el selector de vista comparte la fila y al título le
   * quedan 150 px, o 60 con el botón "Hoy"): "31 ago – 6 sep", "Jue, 27 ago" y
   * "Ago 2026" entran enteros y no cambian de forma al navegar. En escritorio, largo.
   */
  const [titulo, unidad] = (() => {
    if (!conEje) return [capitalize(format(currentMonth, esEscritorio ? t.formatos.mesLargo : t.formatos.mesCorto, { locale })), 'mes' as const]
    if (vista === 'dia') {
      return [capitalize(format(selectedDay, esEscritorio ? t.formatos.diaLargo : t.formatos.diaCorto, { locale })), 'dia' as const]
    }

    const [primero, ultimo] = [diasDelEje[0], diasDelEje[diasDelEje.length - 1]]
    const mismoMes = isSameMonth(primero, ultimo)
    const desde = format(primero, mismoMes ? 'd' : (esEscritorio ? t.formatos.semanaDesdeOtroMes : t.formatos.semanaDesdeOtroMesCorto), { locale })
    const hasta = format(ultimo, esEscritorio ? t.formatos.semanaHasta : t.formatos.semanaHastaCorto, { locale })
    return [capitalize(`${desde} – ${hasta}`), 'semana' as const]
  })()

  /**
   * Si lo que se mira **contiene hoy**, para decidir si hace falta el botón de volver.
   * Se pregunta por la vista y no por el mes a secas (mirando la semana del 20 estás
   * fuera de hoy aunque sea el mismo mes). En la agenda de móvil no aplica.
   */
  const fueraDeHoy = (() => {
    if (vista === 'agenda') return false
    if (vista === 'dia') return !isSameDay(selectedDay, today)
    if (vista === 'semana') return !isSameDay(inicioSemana, today)
    return !isSameMonth(currentMonth, today)
  })()

  /** Volver al presente: `enfocarDia(today)`, escrito así porque el botón no recibe fecha. */
  function irAHoy() {
    enfocarDia(today)
    // La semana vuelve a empezar hoy, aunque hoy ya estuviera entre los siete.
    setInicioSemana(startOfDay(today))
  }

  const sheetKey = editingEvent
    ? `edit-${editingEvent.id}`
    : `create-${format(selectedDay, 'yyyyMMdd')}-${horaInicial ?? ''}`

  return (
    <>
      {/**
        * **El mes se lleva todo el ancho de la pantalla y el eje de horas no**: a 1440 px
        * la rejilla topada a `5xl` quedaba en celdas de 81 px con los títulos truncados.
        * El tope se queda en las vistas con eje, donde más ancho no compra nada y separa
        * la hora de su bloque. **Va en el eje y no en esta caja** (28-12-2026): aquí movía la
        * cabecera —el selector Día/Semana/Mes y el `+` saltaban ~90 px al pasar de Mes a Semana—,
        * y ahora la cabecera ocupa el mismo ancho en las tres vistas.
        */}
      <div className="pb-6 lg:px-6 lg:py-4">
        <CalendarHeader
          titulo={titulo}
          unidad={unidad}
          vista={vista}
          onVista={cambiarVista}
          vistas={vistas}
          onPrev={irAnterior}
          onNext={irSiguiente}
          navegacionPausada={buscandoEnAgenda}
          onHoy={irAHoy}
          fueraDeHoy={fueraDeHoy}
          onAdd={() => openCreate(fechaParaApuntar)}
          fija={conEje}
        />

        {/* Con el eje de horas delante la pantalla es solo el eje: sin lista al lado, que
            le quitaría el ancho que necesita un bloque para decir algo. */}
        {conEje ? (
          <div className="mt-2 lg:mx-auto lg:mt-4 lg:max-w-5xl">
            {/* **Un día solo con tareas** (27-12-2026), en la vista Día: sin ningún plan con hora, el eje era un
                papel en blanco con «2 tareas» arriba, pequeño, y lo único que había que hacer ese día quedaba a un
                toque más. Ahora van **encima del eje**, enteras y con su casilla; el eje vacío sigue debajo con
                sus franjas para apuntar. Con algún plan con hora, las tareas vuelven a la franja de arriba. */}
            {tareasDelDiaSolas.length > 0 && (
              <div data-tareas-del-dia-solas className="mb-2 overflow-hidden rounded-2xl border border-line bg-white px-3 py-1 shadow-sm lg:mb-4">
                <DayTasks
                  tasks={tareasDelDiaSolas}
                  kids={kids}
                  members={members}
                  hoy={getLocalDateString(today)}
                  onToggle={tareaAMano.marcar}
                  onEdit={tareaAMano.editar}
                  plegable={false}
                />
              </div>
            )}
            <Timeline
              days={diasDelEje}
              events={eventos}
              cumples={cumples}
              kids={kids}
              members={members}
              tasks={tareasPendientes}
              tiempo={tiempo}
              tiempoHoras={tiempoHoras}
              onEdit={openEdit}
              onAdd={openCreate}
              onPrev={irAnterior}
              onNext={irSiguiente}
              seleccionado={selectedDay}
              onElegirDia={elegirDiaDelEje}
              onVerTareas={setTareasDelDiaAbiertas}
              onVerTiempo={setTiempoDelDiaAbierto}
              porHoras={porHoras}
              onPorHoras={setPorHoras}
              tareasAparte={tareasDelDiaSolas.length > 0}
            />
          </div>
        ) : (
          /**
           * El mes y la agenda: **al lado a partir de 1400 px, y debajo por debajo de
           * ahí**. La rejilla se lleva el espacio libre y la lista una columna fija de
           * 380. Desde `lg` (1024 px) a la rejilla le quedaban celdas de 49 px, más
           * estrechas que en un móvil. Apilados no se esconde nada (la lista lleva el
           * buscador). 1400 es una cuenta: el ancho en que la celda llega a 100 px, lo
           * que mide un título con su hora delante.
           */
          <div className="mt-3 lg:mt-4 min-[1400px]:grid min-[1400px]:grid-cols-[minmax(0,1fr)_380px] min-[1400px]:gap-6 min-[1400px]:items-start">
            {/* El mes y su bloque de ausencias van juntos: en móvil solo cuando se
                despliega, y en escritorio siempre. */}
            <div className={vista === 'mes' ? '' : 'hidden lg:block'}>
              {/* Por debajo de 360 px la tarjeta va de borde a borde: a 320, con 16 px de margen la celda medía 40 de ancho,
                  por debajo de los 44 de un toque, y con 4 se quedaba en 43. */}
              <div className="mx-4 max-[359px]:mx-0 lg:mx-0">
                <Card padded={false}>
                  {/* El desliz va en la rejilla y no en la tarjeta: bajo ella hay listas
                      que no deben cambiar el mes al arrastrar. */}
                  <div {...desliz}>
                    <MonthGrid
                      currentMonth={currentMonth}
                      selectedDay={selectedDay}
                      events={eventos}
                      tasks={tareasPendientes}
                      kids={kids}
                      members={members}
                      tiempo={tiempo}
                      onSelectDay={selectDay}
                      onCreateDay={openCreate}
                      onOpenEvent={openEdit}
                    />
                  </div>

                  {/* El panel del día, pegado a la rejilla y **antes** de los bloques de
                      debajo (habla del día tocado, ellos del mes entero). **En móvil sale
                      siempre, también con hoy elegido**, para que «¿qué hay este día?» se
                      conteste siempre en el mismo sitio; lo que viene se mira en la vista
                      Agenda. En escritorio, con hoy elegido no sale: es lo que ya cuenta
                      la agenda. */}
                  <div className={isSameDay(selectedDay, today) ? 'lg:hidden' : ''}>
                    <DayPanel
                      day={selectedDay}
                      events={eventos}
                      cumples={cumples}
                      tasks={tareasPendientes}
                      tiempo={tiempo[getLocalDateString(selectedDay)]}
                      horas={tiempoHoras[getLocalDateString(selectedDay)]}
                      kids={kids}
                      members={members}
                      onEdit={openEdit}
                      onToggleTask={tareaAMano.marcar}
                      onEditTask={tareaAMano.editar}
                      eleccion={eleccion}
                    />
                  </div>
                  {isSameDay(selectedDay, today) && (
                    <div className="hidden lg:block">
                      {/**
                       * Que la rejilla se toca: con el dedo no hay hover y, con hoy elegido,
                       * debajo del mes no aparece nada. "Elige" y no "toca": la lee un dedo y
                       * un ratón. Ocupa el hueco del panel y **desaparece al tocar un día**;
                       * vuelve al pulsar "Hoy". En escritorio, solo.
                       */}
                      <p className="border-t border-hairline px-4 py-2.5 text-xs text-muted">
                        {t.mes.eligeUnDia}
                      </p>
                    </div>
                  )}

                  {/* Lo que viene, a un toque: es la vista Agenda, la del selector de arriba. */}
                  <div className="border-t border-hairline px-3 lg:hidden">
                    <button
                      type="button"
                      onClick={() => cambiarVista('agenda')}
                      className="flex min-h-11 w-full items-center gap-0.5 px-1 text-xs font-semibold text-primary-strong"
                    >
                      {t.mes.verTodoLoQueViene}
                      <ChevronRight size={14} strokeWidth={2.6} aria-hidden />
                    </button>
                  </div>

                </Card>

                {/* Los dos vecinos del mes, en **su propia tarjeta** y no dentro de la del
                    calendario: colgando de la rejilla se leerían como parte de ella. Si no
                    hay ni ausencias ni cumpleaños no se pinta (los dos bloques devuelven
                    `null` y quedaría una caja vacía). */}
                {(ausenciasVisibles.length > 0 || cumplesVisibles.length > 0) && (
                  <Card padded={false} className="mt-2">
                    <Availability
                      ausencias={ausenciasVisibles}
                      kids={kids}
                      members={members}
                      onEdit={openEdit}
                    />

                    {/* Los cumpleaños, debajo de las ausencias y con su misma forma. Van los
                        últimos: una ausencia cambia los planes de la casa y un cumpleaños se
                        felicita. */}
                    <Birthdays
                      cumples={cumplesVisibles}
                      kids={kids}
                      members={members}
                      onEdit={openEdit}
                    />
                  </Card>
                )}
              </div>
            </div>

            {/* El aire entre el mes y la lista cuando van apilados: la lista trae el suyo en
                móvil (`pt-4`) y lo quita en escritorio (`lg:pt-0`); entre 1024 y 1400 vuelve a
                ir debajo y hace falta otra vez.

                **Al lado, la columna se desplaza por dentro** (`sticky` y scroll propio): la
                lista es más alta que el mes y, dentro del scroll de la página, arrastraba la
                rejilla fuera de pantalla al deslizarse hasta un día. */}
            {/* En móvil, con el mes delante, la agenda no se pinta debajo: repetiría el panel
                del día. Vive en su vista, a la que lleva "Ver todo lo que viene". */}
            <div className={`${vista === 'mes' ? 'max-lg:hidden' : ''} lg:mt-6 min-[1400px]:sticky min-[1400px]:top-4 min-[1400px]:mt-0 min-[1400px]:max-h-[calc(100vh-2rem)] min-[1400px]:overflow-y-auto`}>
              <AgendaList
                desde={desdeAgenda}
                /* El salto de la lista hasta el día elegido solo tiene sentido con la agenda
                   **al lado**: debajo, deslizar la página hasta una fila se llevaría de
                   delante el panel del día que se acaba de abrir. Se usa `dosColumnas`
                   (corte de 1400) y no el `lg` de siempre. */
                focusDay={dosColumnas ? selectedDay : undefined}
                /* Entrar en la vista Agenda (solo existe en el móvil) la coloca en el día elegido. */
                entrada={!esEscritorio && vista === 'agenda' ? entradaAgenda : undefined}
                elegido={!esEscritorio && vista === 'agenda' ? selectedDay : undefined}
                events={eventos}
                kids={kids}
                members={members}
                tasks={tareasPendientes}
                tiempo={tiempo}
                tiempoHoras={tiempoHoras}
                onToggleTask={tareaAMano.marcar}
                      onEditTask={tareaAMano.editar}
                buscador={buscador}
                onEdit={openEdit}
                onAdd={openCreate}
              />
            </div>
          </div>
        )}
      </div>

      <EventSheet
        key={sheetKey}
        open={sheetOpen}
        mode={editingEvent ? 'edit' : 'create'}
        initial={editingEvent}
        defaultDate={selectedDay}
        defaultTime={horaInicial}
        kids={kids}
        members={members}
        onClose={() => setSheetOpen(false)}
        onCreate={handleCreate}
        onCreateSeries={handleCreateSeries}
        onCreateYearlySeries={handleCreateYearlySeries}
        onUpdate={updateEvent}
        onDelete={deleteEvent}
        onDeleteSeries={deleteEventSeries}
        onCrearTarea={propuesta => { setSheetOpen(false); tareaAMano.crear(propuesta) }}
      />

      {/* Las tareas de un día del eje, al tocar «2 tareas» (27-12-2026): en Día y Semana se contaban y
          no se podían ver ni marcar sin cambiar de vista. Es la misma fila del resto del calendario
          (`DayTasks`), con las mismas reglas para marcar y abrir. */}
      <BottomSheet
        open={!!tareasDelDiaAbiertas}
        title={tareasDelDiaAbiertas ? capitalize(format(tareasDelDiaAbiertas, t.formatos.dia, { locale })) : ''}
        onClose={() => setTareasDelDiaAbiertas(null)}
      >
        <div className="px-3 pb-6" data-tareas-del-dia>
          {tareasDelDiaAbiertas && (
            <DayTasks
              tasks={selectTareasDelDia(tareasPendientes, getLocalDateString(tareasDelDiaAbiertas), getLocalDateString(today))}
              kids={kids}
              members={members}
              hoy={getLocalDateString(today)}
              onToggle={tareaAMano.marcar}
              onEdit={tarea => { setTareasDelDiaAbiertas(null); tareaAMano.editar(tarea) }}
              plegable={false}
            />
          )}
        </div>
      </BottomSheet>

      {/* El tiempo de un día de la semana, al tocar su día en la cabecera pegada del móvil, donde solo cabe en
          corto. «Ver por horas» no navega: lleva a la vista Día de ese día con las horas desplegadas. */}
      <TiempoDelDiaSheet
        open={!!tiempoDelDiaAbierto}
        onClose={() => setTiempoDelDiaAbierto(null)}
        dia={tiempoDelDiaAbierto}
        tiempo={tiempoDelDiaAbierto ? tiempo[getLocalDateString(tiempoDelDiaAbierto)] : undefined}
        horas={tiempoDelDiaAbierto ? tiempoHoras[getLocalDateString(tiempoDelDiaAbierto)] : undefined}
        events={eventos}
        ciudad={family?.weather_city?.split(',')[0]}
        onVerPorHoras={() => {
          if (!tiempoDelDiaAbierto) return
          enfocarDia(startOfDay(tiempoDelDiaAbierto))
          setVista('dia')
          setPorHoras(true)
          setTiempoDelDiaAbierto(null)
        }}
      />

      {tareaAMano.sheets}
    </>
  )
}
