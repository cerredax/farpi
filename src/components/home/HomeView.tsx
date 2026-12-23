'use client'

import { format, isToday, parseISO } from 'date-fns'
import { useMemo, useState } from 'react'
import { useStore } from '@/lib/store-context'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { useIsClient } from '@/hooks/useIsClient'
import { getDayPeriod, getGreeting } from '@/lib/date-utils'
import { capitalize, normalizaParaBuscar } from '@/lib/text'
import { selectExpiringDocs, selectTodayEvents, selectTodayTasks, selectUpcomingEvents } from '@/lib/selectors'
import { cumplesDeLaCasa, type CumpleEnCasa } from '@/lib/birthdays'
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
import { EventSheet } from '@/components/calendar/EventSheet'
import { OffDayConfirmDialog } from '@/components/tasks/OffDayConfirmDialog'
import { ItemSheet } from '@/components/lists/ItemSheet'
import { AccionesDeDictado, PropuestaDeItems, useDictarItems } from '@/components/lists/useDictarItems'
import { ChildSheet } from '@/components/settings/ChildSheet'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { BotonMicrofono, ErrorDeDictado } from '@/components/ui/BotonMicrofono'
import type { Child, Event, Task } from '@/types'

export function HomeView() {
  const t = useT()
  const locale = localeDeFechas(useIdioma())
  const { kids, members, allEvents, pendingTasks, todayMeals, pendingItems, documents, lists, allListItems, toggleTask, toggleListItem, createListItem, createEvent, updateEvent, deleteEvent, deleteEventSeries, createKid, updateKid, deleteKid } = useStore()
  const [confirmTask, setConfirmTask] = useState<Task | null>(null)
  /** Si está abierto el sheet de apuntar algo en la cesta. */
  const [apuntandoEnCesta, setApuntandoEnCesta] = useState(false)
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

  // Saludo y fecha abren la tarjeta del día en lugar del rótulo en mayúsculas
  // que había ("Lo que hay que hacer hoy"): dicen lo mismo y son cercanos.
  // Estuvieron en la cabecera hasta hoy y de ahí se van, porque enseñarlos en
  // los dos sitios era decir dos veces la misma hora.
  //
  // Solo en el navegador, con la misma guarda que usaba `TopBar`: /home se
  // prerenderiza, así que el HTML servido llevaría el día del build y la hora
  // del build. Hasta que hidrata se deja el hueco, para que nada salte.
  const ahora = useIsClient() ? new Date() : null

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
          <div className="relative space-y-3">
            <div className="min-h-[3.25rem]">
              {ahora && (
                <>
                  <p className="text-lg font-bold text-ink leading-tight lg:text-2xl">{getGreeting(ahora, t.inicio.saludo)}</p>
                  <p className="text-sm font-semibold text-muted">
                    {capitalize(format(ahora, t.inicio.formatoFecha, { locale }))}
                  </p>
                </>
              )}
            </div>

            {/* Las etiquetas de los hijos vivían aquí debajo: ocupaban una fila
                entera para repetir nombres que ya salen en cada plan. */}
            <TodayBirthdays cumples={cumplesHoy} onOpen={abrirCumple} />
            <TodayEvents events={todayEvents} kids={kids} members={members} calmMessage={calmMessage} onOpen={setEventoAbierto} ahora={ahora} />
            <TodayTasks tasks={tareasHoy} onToggle={handleTaskToggle} />
            <TodayMealsRow meals={todayMeals} />
          </div>
        </div>

        {/* Pegado a la tarjeta del día porque es lo que más caduca —valga la
            palabra— de todo lo que hay debajo: un DNI vencido estropea el
            viaje del mes que viene, y la compra puede esperar al scroll. */}
        <ExpiringDocs docs={papeles} />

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
        />
        <HomeTasks pendingTasks={tareasResto} onToggle={handleTaskToggle} />
        <UpcomingEvents events={upcoming} kids={kids} members={members} onOpen={setEventoAbierto} />
        <UpcomingBirthdays cumples={cumplesProximos} onOpen={abrirCumple} />
      </div>

      {/* La `key` cuelga del evento para que el formulario arranque con lo que
          tiene ese plan y no con lo del anterior, igual que en el calendario.
          `onCreate` es el del store por honestidad —el contrato lo pide—, pero
          en modo edición no hay camino que llegue a él. */}
      <EventSheet
        key={eventoAbierto ? `edit-${eventoAbierto.id}` : 'sin-evento'}
        open={!!eventoAbierto}
        mode="edit"
        initial={eventoAbierto}
        kids={kids}
        members={members}
        onClose={() => setEventoAbierto(null)}
        onCreate={createEvent}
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
