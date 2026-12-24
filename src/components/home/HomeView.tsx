'use client'

import { isToday, parseISO } from 'date-fns'
import { useMemo, useState } from 'react'
import { useStore } from '@/lib/store-context'
import { useT } from '@/lib/i18n/contexto'
import { useIsClient } from '@/hooks/useIsClient'
import { getDayPeriod, getGreeting } from '@/lib/date-utils'
import { normalizaParaBuscar } from '@/lib/text'
import { selectExpiringDocs, selectTodayEvents, selectTodayTasks, selectUpcomingEvents } from '@/lib/selectors'
import { cumplesDeLaCasa, type CumpleEnCasa } from '@/lib/birthdays'
import { mananaVaPrimero } from '@/lib/inicio'
import { TodayEvents } from './TodayEvents'
import { TodayBirthdays } from './TodayBirthdays'
import { UpcomingBirthdays } from './UpcomingBirthdays'
import { TodayTasks } from './TodayTasks'
import { TodayMealsRow } from './TodayMealsRow'
import { PendingItems } from './PendingItems'
import { HomeTasks } from './HomeTasks'
import { ExpiringDocs } from './ExpiringDocs'
import { ActivarAvisos } from './ActivarAvisos'
import { UpcomingEvents } from './UpcomingEvents'
import { DayIllustration } from './DayIllustration'
import { MenuDeAlta, type QueApuntar } from './MenuDeAlta'
import { ResumenDelDia } from './ResumenDelDia'
import { TiempoDeHoy } from './TiempoDeHoy'
import { EventSheet } from '@/components/calendar/EventSheet'
import { OffDayConfirmDialog } from '@/components/tasks/OffDayConfirmDialog'
import { TaskSheet } from '@/components/tasks/TaskSheet'
import { ItemSheet } from '@/components/lists/ItemSheet'
import { AccionesDeDictado, PropuestaDeItems, useDictarItems } from '@/components/lists/useDictarItems'
import { ChildSheet } from '@/components/settings/ChildSheet'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { BotonMicrofono, ErrorDeDictado } from '@/components/ui/BotonMicrofono'
import type { Child, Event, Task } from '@/types'

export function HomeView() {
  const t = useT()
  const { kids, members, allEvents, pendingTasks, todayMeals, pendingItems, documents, lists, allListItems, toggleTask, toggleListItem, createListItem, createTask, createEvent, createEventSeries, createYearlySeries, updateEvent, deleteEvent, deleteEventSeries, createKid, updateKid, deleteKid } = useStore()
  const [confirmTask, setConfirmTask] = useState<Task | null>(null)
  /** Si está abierto el sheet de apuntar algo en la cesta. */
  const [apuntandoEnCesta, setApuntandoEnCesta] = useState(false)
  /** El menú del `+` de la tarjeta (qué apuntar), y los dos formularios que abre además del de la cesta. */
  const [altaAbierta, setAltaAbierta] = useState(false)
  const [creandoPlan, setCreandoPlan] = useState(false)
  const [creandoTarea, setCreandoTarea] = useState(false)
  const [dictandoCompra, setDictandoCompra] = useState(false)
  const compra = lists.find(lista =>
    ['compra', 'lista de la compra', 'shopping', 'shopping list'].includes(normalizaParaBuscar(lista.name.trim())),
  )
  const vozCompra = useDictarItems(compra?.id, () => setDictandoCompra(false))

  function abrirDictadoCompra() {
    setDictandoCompra(true)
    vozCompra.dictado.iniciar()
  }

  function cerrarDictadoCompra() {
    if (vozCompra.guardando) return
    vozCompra.descartar()
    setDictandoCompra(false)
  }
  /**
   * El plan que se está mirando de cerca. Inicio **abre lo apuntado** desde el
   * 04-09-2026: tocar un plan enseñaba y no hacía nada, así que cambiar la hora
   * de la cita del dentista era ir al calendario y buscarla otra vez.
   *
   * Es el mismo formulario del calendario y solo en modo edición: aquí no hay
   * día elegido ni franja pulsada, así que apuntar algo nuevo sigue siendo cosa
   * del calendario, que es donde se ve dónde cae.
   */
  const [eventoAbierto, setEventoAbierto] = useState<Event | null>(null)
  /** La persona de casa cuyo cumpleaños se está cambiando: se cambia en su ficha. */
  const [hijoAbierto, setHijoAbierto] = useState<Child | null>(null)

  /**
   * Tocar un cumpleaños lo abre **donde vive**, sin salir de Inicio. Un cumpleaños
   * apuntado es un evento y se edita con el formulario del calendario; el de quien
   * es de la casa no está apuntado en ningún sitio, se deduce de su fecha de
   * nacimiento, y esa se cambia en su ficha (`ChildSheet`, el de Ajustes). Mandar
   * los dos al mismo formulario obligaría a dar de alta a la abuela como persona
   * de la familia (ver `lib/birthdays.ts`).
   */
  function abrirCumple(cumple: CumpleEnCasa) {
    if (cumple.apuntado) {
      const evento = allEvents.find(e => e.id === cumple.id)
      if (evento) setEventoAbierto(evento)
      return
    }
    const hijo = kids.find(k => k.id === cumple.id)
    if (hijo) setHijoAbierto(hijo)
  }

  function elegirAlta(que: QueApuntar) {
    setAltaAbierta(false)
    if (que === 'plan') setCreandoPlan(true)
    else if (que === 'tarea') setCreandoTarea(true)
    else setApuntandoEnCesta(true)
  }

  function handleTaskToggle(id: string) {
    const task = pendingTasks.find(t => t.id === id)
    if (task && task.due_date && !isToday(parseISO(task.due_date))) {
      setConfirmTask(task)
    } else {
      toggleTask(id)
    }
  }

  const todayEvents = useMemo(() => selectTodayEvents(allEvents), [allEvents])
  const upcoming    = useMemo(() => selectUpcomingEvents(allEvents), [allEvents])

  // Lo único de la casa que se estropea solo y sin avisar. Los días en que no
  // hay nada que renovar, esto no pinta nada.
  const papeles     = useMemo(() => selectExpiringDocs(documents), [documents])

  // Los cumpleaños de casa no se guardan: salen de la fecha de nacimiento que ya
  // está en Ajustes. Los de fuera —la abuela, el amigo del cole— sí están
  // apuntados, como evento del calendario. Aquí se juntan, porque en la tarjeta
  // de hoy son lo mismo: alguien de quien hay que acordarse. Se parten en dos
  // porque el de hoy y los que vienen no se leen igual: uno se felicita y los
  // otros se preparan.
  const cumples     = useMemo(() => cumplesDeLaCasa(kids, allEvents), [kids, allEvents])
  const cumplesHoy  = cumples.filter(c => c.dias === 0)
  const cumplesProximos = cumples.filter(c => c.dias > 0)

  /**
   * A qué cesta va lo que se apunte desde Inicio.
   *
   * La que más cosas tiene pendientes, que en una casa es la de la compra
   * prácticamente siempre; si no falta nada en ninguna, la primera. **Se elige
   * una y se dice cuál** —el sheet se titula "Añadir a Compra"— en vez de
   * ofrecer un selector de listas: apuntar desde aquí existe para que "se ha
   * acabado el café" cueste dos toques, y un desplegable delante lo devuelve a
   * cuatro. Para elegir cesta ya está la pantalla de listas, a un toque de aquí.
   *
   * `null` sin ninguna lista creada: entonces no hay botón.
   */
  const cestaDestino = useMemo(() => {
    if (lists.length === 0) return null
    const pendientesPorLista = new Map<string, number>()
    for (const item of pendingItems) {
      pendientesPorLista.set(item.list_id, (pendientesPorLista.get(item.list_id) ?? 0) + 1)
    }
    return lists.reduce(
      (mejor, lista) =>
        (pendientesPorLista.get(lista.id) ?? 0) > (pendientesPorLista.get(mejor.id) ?? 0) ? lista : mejor,
      lists[0],
    )
  }, [lists, pendingItems])

  // Las sugerencias del sheet salen de todo lo que la familia ha apuntado alguna
  // vez, igual que en la pantalla de listas.
  const historialItems = useMemo(() => allListItems.map(item => item.text), [allListItems])

  // Lo de hoy sube a la tarjeta; lo demás baja a "Cosas por hacer". Antes esa
  // lista mezclaba lo de esta tarde con lo de dentro de tres semanas, y hoy no
  // aparecía por ningún lado pese a que la tarjeta lo prometía.
  const { hoy: tareasHoy, resto: tareasResto } = useMemo(
    () => selectTodayTasks(pendingTasks),
    [pendingTasks],
  )

  // El mensaje de calma solo cuando el día está vacío de verdad: si hay tareas
  // para hoy, la tarjeta ya tiene algo que enseñar.
  //
  // Son dos frases porque no es lo mismo un día vacío con la casa al día que uno
  // sin nada a una hora **pero con cosas pendientes** debajo. La segunda decía
  // «Hoy no hay nada señalado. Lo demás puede esperar.» y se cambió el 05-09-2026:
  // salía justo cuando sí quedaba algo —tareas sin fecha, la compra— y encima
  // pegada a los bloques que las enseñan, así que la app decidía por la casa que
  // eso podía esperar. Ahora dice lo que pasa y se calla el resto, que está ahí
  // debajo con sus propios títulos.
  const diaVacio = todayEvents.length === 0 && tareasHoy.length === 0 && cumplesHoy.length === 0
  const calmMessage = !diaVacio
    ? null
    : pendingTasks.length === 0 && pendingItems.length === 0
      ? t.inicio.calmaTotal
      : t.inicio.sinAgenda

  // El saludo abre la tarjeta del día en lugar del rótulo en mayúsculas que había
  // ("Lo que hay que hacer hoy"): dicen lo mismo y son cercanos. **La fecha ya no
  // va aquí sino en la cabecera de la app** (`TopBar`, donde en las demás pantallas
  // pone su nombre), y en su renglón, bajo el saludo, va el tiempo de hoy.
  //
  // Solo en el navegador: /home se prerenderiza, así que el HTML servido llevaría
  // el día del build y la hora del build. Hasta que hidrata se deja el hueco, para
  // que nada salte.
  const ahora = useIsClient() ? new Date() : null

  // De noche —o con la tarde ya hecha— lo que se pregunta es qué hay mañana, y esa
  // caja sube bajo la tarjeta del día. Con el mismo reloj que el saludo, y nunca
  // antes de hidratar.
  const mananaArriba = ahora ? mananaVaPrimero(ahora, todayEvents) : false

  return (
    // Los sheets van **fuera** del contenedor de abajo, y no es cosmética: ese
    // div lleva `space-y-6`, que separa a sus hijos con un margen. Un
    // `BottomSheet` cerrado es `fixed bottom-0` con `translate-y-full`, y en una
    // caja fija ese margen entra en la cuenta del `bottom`: corre el ancla 24 px
    // hacia arriba y el desplazamiento —el 100 % de su propia altura— ya no
    // basta para sacarla de la pantalla.
    //
    // El resultado era el sheet del plan asomando por abajo y tapando media
    // etiqueta de la barra de navegación. El otro sheet, al que `space-y` no le
    // pone margen, asomaba 0 px: eso fue lo que lo delató. Solo en móvil,
    // porque en `lg` el espaciado se apaga y el sheet es modal centrado. Lo
    // vigila `e2e/movil.spec.ts` en todas las rutas.
    <>
      {/* En escritorio Inicio deja de ser una columna larga: la tarjeta de hoy
          ocupa el ancho —es el titular de la pantalla— y debajo las secciones
          se reparten en dos columnas, para que "qué hay que saber hoy" entre de
          una vez sin bajar. La rejilla va en este mismo div y cada hijo dice si
          ocupa una o dos, así que por debajo de `lg` el DOM no cambia.

          `[&>*:last-child:nth-child(even)]:col-span-2` cierra el hueco de la
          derecha (09-09-2026). La tarjeta del día es el hijo 1 y ocupa la fila
          entera, así que los pares caen en la columna izquierda: una sección
          par **y** última es una que se queda sola con medio ancho de pantalla
          en blanco al lado. Se estira y ya. Los impares no se tocan, que esos
          tienen compañera a la derecha. Con las secciones que se pintan solas
          cuando tienen algo, cuántas hay cambia cada día, así que la cuenta la
          hace el CSS y no un `useMemo` que tendría que repetir aquí la regla de
          vacío de cada una. */}
      <div className="max-w-lg mx-auto px-4 py-6 space-y-6 lg:max-w-5xl lg:px-6 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-5 lg:items-start lg:[&>*:last-child:nth-child(even)]:col-span-2">
        <div className="relative overflow-hidden rounded-[2rem] border border-line bg-warm p-4 shadow-sm lg:col-span-2 lg:p-6">
          {ahora && <DayIllustration period={getDayPeriod(ahora)} />}
          <div className="relative flex flex-col gap-2.5">
            {/* **La cabecera en el móvil es una rejilla de dos filas** (24-12-2026: el saludo, el
                tiempo y el `+` se comían 134 px antes del primer plan; ahora ~100): el saludo
                arriba, a lo ancho, y debajo el tiempo a la izquierda y el `+` a la derecha. La
                casa de la esquina (64 px) acaba antes de que empiece esa segunda fila, así que
                ni el `+` ni el tiempo se le meten debajo aunque no haya ciudad.

                Desde `lg` vuelve a ser una columna, como siempre: el saludo con el tiempo debajo
                y, aparte, la fila de «Siguiente» con el `+`. La caja del medio y la de
                `ResumenDelDia` son `contents` en el móvil, para que sus hijos sean celdas de la
                rejilla, y bloque y fila en escritorio. El alto mínimo del saludo es lo que
                impide que salte al hidratar. */}
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 lg:flex lg:flex-col lg:items-stretch lg:gap-2.5">
              <div className="contents lg:block lg:min-h-[3.25rem]">
                <div className="min-h-6 max-lg:col-span-2 lg:min-h-8">
                  {ahora && <p className="text-lg font-bold text-ink leading-tight lg:text-2xl">{getGreeting(ahora, t.inicio.saludo)}</p>}
                </div>
                <TiempoDeHoy ahora={ahora} />
              </div>

              <ResumenDelDia events={todayEvents} ahora={ahora} onAlta={() => setAltaAbierta(true)} />
            </div>

            {/* Las etiquetas de los hijos vivían aquí debajo: ocupaban una fila
                entera para repetir nombres que ya salen en cada plan. */}
            <TodayBirthdays cumples={cumplesHoy} onOpen={abrirCumple} />

            {/* **Una sola superficie** con separadores, y no tres cajas blancas con
                borde y sombra dentro de la tarjeta (caja dentro de caja dentro de
                caja). Cada bloque solo pone su rótulo y sus filas; el recuadro y las
                líneas entre ellos son de aquí.

                En escritorio los bloques que haya se reparten **en columnas del
                mismo ancho** (`grid-flow-col`: tantas como bloques, no tres fijas) y
                las líneas pasan a ser verticales. Por debajo de `lg` no cambia nada:
                siguen apilados. `empty:hidden` apaga el recuadro cuando ningún bloque
                tiene nada que decir —un día solo con un cumpleaños—, que de otro modo
                sería una caja blanca vacía. */}
            <div className="divide-y divide-hairline overflow-hidden rounded-3xl border border-white bg-white/80 shadow-sm empty:hidden lg:grid lg:grid-flow-col lg:auto-cols-[minmax(0,1fr)] lg:divide-x lg:divide-y-0">
              <TodayEvents events={todayEvents} kids={kids} members={members} calmMessage={calmMessage} onOpen={setEventoAbierto} ahora={ahora} />
              <TodayTasks tasks={tareasHoy} onToggle={handleTaskToggle} />
              <TodayMealsRow meals={todayMeals} />
            </div>
          </div>
        </div>

        {/* Pegado a la tarjeta del día porque es lo que más caduca —valga la
            palabra— de todo lo que hay debajo: un DNI vencido estropea el
            viaje del mes que viene, y la compra puede esperar al scroll. */}
        <ExpiringDocs docs={papeles} />

        {/* De noche, «Mañana» sube aquí (`mananaVaPrimero`) y el resto de lo que
            viene se queda abajo, donde estaba. */}
        {mananaArriba && (
          <UpcomingEvents events={upcoming} kids={kids} members={members} onOpen={setEventoAbierto} solo="manana" />
        )}

        {/* Solo mientras nadie haya activado los avisos en este móvil. */}
        <ActivarAvisos />

        {/* Después de hoy, lo que se toca a diario: la compra pendiente y las
            tareas. Lo que viene cierra. */}
        <PendingItems
          items={pendingItems}
          onToggle={toggleListItem}
          onAdd={cestaDestino ? () => setApuntandoEnCesta(true) : undefined}
          onDictar={compra && vozCompra.dictado.soportado ? abrirDictadoCompra : undefined}
          cestaLabel={cestaDestino?.name}
          principal={cestaDestino?.id}
        />
        <HomeTasks pendingTasks={tareasResto} onToggle={handleTaskToggle} />
        <UpcomingEvents events={upcoming} kids={kids} members={members} onOpen={setEventoAbierto} solo={mananaArriba ? 'resto' : undefined} />
        <UpcomingBirthdays cumples={cumplesProximos} onOpen={abrirCumple} />
      </div>

      {/* Un solo formulario para **abrir** un plan y para **apuntar uno** desde el
          `+` de la tarjeta, y no dos: cada `EventSheet` pinta sus campos con ids
          fijos (`#event-title`), y dos en la misma página los repetirían.

          La `key` cuelga del evento para que el formulario arranque con lo que
          tiene ese plan y no con lo del anterior, igual que en el calendario. Al
          crear no hay día elegido ni franja pulsada: es hoy, y el resto se cambia
          en el propio formulario. */}
      <EventSheet
        key={eventoAbierto ? `edit-${eventoAbierto.id}` : creandoPlan ? 'crear-plan' : 'sin-evento'}
        open={!!eventoAbierto || creandoPlan}
        mode={eventoAbierto ? 'edit' : 'create'}
        initial={eventoAbierto}
        kids={kids}
        members={members}
        onClose={() => { setEventoAbierto(null); setCreandoPlan(false) }}
        onCreate={createEvent}
        onCreateSeries={createEventSeries}
        onCreateYearlySeries={createYearlySeries}
        onUpdate={updateEvent}
        onDelete={deleteEvent}
        onDeleteSeries={deleteEventSeries}
      />

      {/* La ficha de una persona de casa, la misma de Ajustes y solo en modo
          edición: aquí se llega para cambiar una fecha de nacimiento mal puesta.
          `onCreate` va porque el contrato lo pide, y la `key` cuelga de la
          persona por lo mismo que la del plan. */}
      <ChildSheet
        key={hijoAbierto ? `hijo-${hijoAbierto.id}` : 'sin-hijo'}
        open={!!hijoAbierto}
        mode="edit"
        kind={hijoAbierto?.kind ?? 'hijo'}
        initial={hijoAbierto}
        onClose={() => setHijoAbierto(null)}
        onCreate={createKid}
        onUpdate={updateKid}
        onDelete={deleteKid}
      />

      {/* El menú del `+` y el formulario de tarea, que es el de Tareas en modo crear
          (`onUpdate` y `onDelete` son de mentira por lo mismo que en el de la cesta).
          Fuera del contenedor de arriba por lo del `space-y`, como los demás. */}
      <MenuDeAlta
        open={altaAbierta}
        cesta={cestaDestino?.name ?? null}
        onElegir={elegirAlta}
        onClose={() => setAltaAbierta(false)}
      />
      <TaskSheet
        open={creandoTarea}
        mode="create"
        kids={kids}
        members={members}
        onClose={() => setCreandoTarea(false)}
        onCreate={createTask}
        onUpdate={async () => false}
        onDelete={() => {}}
      />

      {/* El mismo sheet de la pantalla de listas, en modo crear y con la cesta
          dicha en el título. `onUpdate` y `onDelete` son de mentira porque el
          contrato los pide, pero en modo crear no hay camino que llegue a
          ellos. Fuera del contenedor de arriba por lo del `space-y`, como los
          otros dos. */}
      <ItemSheet
        open={apuntandoEnCesta}
        mode="create"
        titulo={cestaDestino ? t.inicio.anadirA(cestaDestino.name) : undefined}
        listaPorDefecto={cestaDestino?.id}
        historial={historialItems}
        onClose={() => setApuntandoEnCesta(false)}
        onCreate={draft => cestaDestino ? createListItem(cestaDestino.id, draft) : Promise.resolve(false)}
        onUpdate={async () => false}
        onDelete={() => {}}
      />

      {(compra || dictandoCompra) && vozCompra.dictado.soportado && (
        <BottomSheet
          open={dictandoCompra}
          title={t.listas.dictado.dictarCompra}
          onClose={cerrarDictadoCompra}
          footer={vozCompra.propuesta && (
            <div className="px-5 pb-8 pt-3">
              <AccionesDeDictado dictado={vozCompra} />
            </div>
          )}
        >
          <div className="space-y-3 px-5 pb-4">
            <BotonMicrofono dictado={vozCompra.dictado} variante="grande" disabled={vozCompra.guardando} />
            <ErrorDeDictado dictado={vozCompra.dictado} />
            <PropuestaDeItems dictado={vozCompra} conAcciones={false} />
          </div>
        </BottomSheet>
      )}

      {/* El mismo diálogo que la pantalla de Tareas. Inicio tenía una copia con
          los botones escritos a mano —y con el verde flojo, blanco sobre
          `primary` a 2,6:1— que además **no sabía de tareas que se repiten**: a
          una tarea diaria le decía "es para el 17 de junio, no para hoy" en vez
          de "es diaria y toca el 17". La misma pregunta desde dos archivos, y la
          copia se había quedado atrás. */}
      <OffDayConfirmDialog
        open={!!confirmTask}
        task={confirmTask}
        onConfirm={() => { if (confirmTask) toggleTask(confirmTask.id); setConfirmTask(null) }}
        onCancel={() => setConfirmTask(null)}
      />
    </>
  )
}
