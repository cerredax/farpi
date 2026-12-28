'use client'

import { useMemo, useState } from 'react'
import { useStore } from '@/lib/store-context'
import { useT } from '@/lib/i18n/contexto'
import { useIsClient } from '@/hooks/useIsClient'
import { fechaDeFuera, getGreeting, getLocalDateString, parseLocalDate } from '@/lib/date-utils'
import {
  selectCalmaDelDia,
  selectCestaDestino,
  selectExpiringDocs,
  selectListaDeLaCompra,
  selectTodayEvents,
  selectTodayTasks,
} from '@/lib/selectors'
import { cumplesDeLaCasa, type CumpleEnCasa } from '@/lib/birthdays'
import { isBirthday } from '@/lib/events'
import { lugarDeLaFamilia } from '@/lib/tiempo'
import { diaElegidoDeLaSemana, esRecargaDe, tareasFueraDelDia } from '@/lib/inicio'
import { useTiempo } from '@/hooks/useTiempo'
import { CLAVE_DIA_TOCADO_EN_INICIO } from '@/lib/sesion-local'
import { ROUTES } from '@/lib/constants'
import { TodayEvents } from './TodayEvents'
import { TodayBirthdays } from './TodayBirthdays'
import { UpcomingBirthdays } from './UpcomingBirthdays'
import { TodayTasks } from './TodayTasks'
import { TodayMealsRow } from './TodayMealsRow'
import { PendingItems } from './PendingItems'
import { HomeTasks } from './HomeTasks'
import { ExpiringDocs } from './ExpiringDocs'
import { ActivarAvisos } from './ActivarAvisos'
import { SemanaDeInicio } from './SemanaDeInicio'
import { MenuDeAlta, type QueApuntar } from './MenuDeAlta'
import { ResumenDelDia } from './ResumenDelDia'
import { TiempoDeHoy } from './TiempoDeHoy'
import { EventSheet } from '@/components/calendar/EventSheet'
import { TiempoDelDiaSheet } from '@/components/calendar/TiempoDelDiaSheet'
import { useTareaAMano } from '@/components/tasks/useTareaAMano'
import { ItemSheet } from '@/components/lists/ItemSheet'
import { AccionesDeDictado, PropuestaDeItems, useDictarItems } from '@/components/lists/useDictarItems'
import { ChildSheet } from '@/components/settings/ChildSheet'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { BotonAlta } from '@/components/ui/BotonAlta'
import { BotonMicrofono, ErrorDeDictado } from '@/components/ui/BotonMicrofono'
import type { Child, Event } from '@/types'

/**
 * Dónde guarda Inicio el día tocado en «Esta semana» mientras dura la pestaña (`YYYY-MM-DD`).
 * La clave vive en `sesion-local.ts` porque cerrar sesión la borra.
 */
const CLAVE_DIA_TOCADO = CLAVE_DIA_TOCADO_EN_INICIO

/**
 * Si todavía no se ha leído el día tocado en este documento. Solo la primera lectura puede venir de una recarga:
 * las siguientes son volver a Inicio sin recargar (desde el calendario, por la barra).
 */
let primeraLectura = true

function leerDiaTocado(): Date | null {
  try {
    if (typeof window === 'undefined') return null
    /**
     * **Recargar Inicio vuelve a hoy** (28-12-2026). `sessionStorage` sobrevive a la recarga, y quien recargaba
     * seguía viendo elegido el día que tocó antes —un domingo 3 de enero siendo lunes 28—, que se leía como un
     * fallo. Se olvida solo en la primera lectura del documento y si lo que se recarga es Inicio (`esRecargaDe`).
     * Contra `ROUTES.home` y no contra `location.pathname`: al llegar desde otra pantalla sin recargar, Next pinta
     * Inicio antes de cambiar la URL, y la de ese momento todavía es la de la pantalla de la que se viene.
     */
    if (primeraLectura) {
      primeraLectura = false
      const navegacion = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      if (esRecargaDe(navegacion, ROUTES.home)) {
        sessionStorage.removeItem(CLAVE_DIA_TOCADO)
        return null
      }
    }
    return fechaDeFuera(sessionStorage.getItem(CLAVE_DIA_TOCADO))
  } catch { return null }
}

export function HomeView() {
  const t = useT()
  const {
    isLoading, hoy, family, kids, members, allEvents, pendingTasks, todayMeals,
    pendingItems, documents, lists, allListItems, toggleListItem, createListItem,
    createEvent, createEventSeries, createYearlySeries, updateEvent, deleteEvent,
    deleteEventSeries, createKid, updateKid, deleteKid,
  } = useStore()
  // Marcar, abrir y apuntar tareas: lo mismo que en Tareas y en el calendario.
  const tareaAMano = useTareaAMano()
  /** La cesta al abrir el formulario, aunque otra persona cambie lo pendiente. */
  const [cestaAbierta, setCestaAbierta] = useState<string | null>(null)
  /** El menú del `+` de la tarjeta (qué apuntar), y los dos formularios que abre además del de la cesta. */
  const [altaAbierta, setAltaAbierta] = useState(false)
  const [creandoPlan, setCreandoPlan] = useState(false)
  /** El día del plan que se apunta: el elegido en «Esta semana», o ninguno (hoy) desde el `+` de la tarjeta. */
  const [diaDelPlanNuevo, setDiaDelPlanNuevo] = useState<Date | undefined>(undefined)
  function apuntarPlan(dia?: Date) {
    setDiaDelPlanNuevo(dia)
    setCreandoPlan(true)
  }
  const [dictandoCompra, setDictandoCompra] = useState(false)
  /**
   * El día tocado en «Esta semana» (`null`: hoy). Lo leen la semana y «Lo demás por hacer».
   *
   * **Sobrevive a salir de Inicio** (27-12-2026): se guarda en `sessionStorage`, y al volver del calendario
   * —adonde lleva el enlace del detalle— sigue elegido el sábado y no vuelve a hoy. Solo en la pestaña y
   * no en `localStorage`: abrir la app otro día empieza otra vez en hoy. Si el guardado se sale de la
   * ventana de siete días, `diaElegidoDeLaSemana` vuelve a hoy sola. Y **recargar Inicio también vuelve a
   * hoy** (28-12-2026, ver `leerDiaTocado`).
   */
  const [diaTocado, setDiaTocadoEnEstado] = useState<Date | null>(leerDiaTocado)
  function setDiaTocado(dia: Date | null) {
    setDiaTocadoEnEstado(dia)
    try {
      if (dia) sessionStorage.setItem(CLAVE_DIA_TOCADO, getLocalDateString(dia))
      else sessionStorage.removeItem(CLAVE_DIA_TOCADO)
    } catch { /* sin almacenamiento (modo privado estricto): se queda en el estado */ }
  }
  const compra = selectListaDeLaCompra(lists)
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
    if (que === 'plan') apuntarPlan()
    else tareaAMano.crear()
  }

  const handleTaskToggle = tareaAMano.marcar

  /*
   * Tocar el tiempo de hoy **abre un sheet con el de hoy** (`TiempoDelDiaSheet`, 27-12-2026). Hasta entonces
   * elegía hoy en «Esta semana» y bajaba hasta su detalle: movía la página y se llevaba el día que se tenía
   * elegido. El sheet se abre encima, y al cerrarlo la página y el día elegido siguen donde estaban.
   */
  const [tiempoDeHoyAbierto, setTiempoDeHoyAbierto] = useState(false)

  const todayEvents = useMemo(() => selectTodayEvents(allEvents, parseLocalDate(hoy)), [allEvents, hoy])
  // La semana usa lo mismo que el calendario: los planes por un lado y los cumpleaños aparte, y el tiempo de la
  // ciudad de la familia (sin ciudad, o si el proveedor falla, vacío y la semana va sin tiempo).
  const eventosSemana = useMemo(() => allEvents.filter(e => !isBirthday(e)), [allEvents])
  const cumplesSemana = useMemo(() => allEvents.filter(isBirthday), [allEvents])
  const lugar = lugarDeLaFamilia(family)
  const ciudad = lugar?.nombre.split(',')[0]
  const { dias: tiempoSemana, horas: horasSemana } = useTiempo(lugar)

  // Lo único de la casa que se estropea solo y sin avisar. Los días en que no
  // hay nada que renovar, esto no pinta nada.
  const papeles = useMemo(() => selectExpiringDocs(documents, hoy), [documents, hoy])

  // Los cumpleaños de casa no se guardan: salen de la fecha de nacimiento que ya
  // está en Ajustes. Los de fuera —la abuela, el amigo del cole— sí están
  // apuntados, como evento del calendario. Aquí se juntan, porque en la tarjeta
  // de hoy son lo mismo: alguien de quien hay que acordarse. Se parten en dos
  // porque el de hoy y los que vienen no se leen igual: uno se felicita y los
  // otros se preparan.
  const cumples = useMemo(() => cumplesDeLaCasa(kids, allEvents, hoy), [kids, allEvents, hoy])
  const cumplesHoy  = cumples.filter(c => c.dias === 0)
  const cumplesProximos = cumples.filter(c => c.dias > 0)

  // A qué cesta va lo que se apunte desde Inicio: la que más tiene pendiente, y se dice cuál. El porqué, en el selector.
  const cestaDestino = useMemo(() => selectCestaDestino(lists, pendingItems), [lists, pendingItems])
  const cestaDelFormulario = lists.find(lista => lista.id === cestaAbierta)

  // Las sugerencias del sheet salen de todo lo que la familia ha apuntado alguna
  // vez, igual que en la pantalla de listas.
  const historialItems = useMemo(() => allListItems.map(item => item.text), [allListItems])

  // Lo de hoy sube a la tarjeta; lo demás baja a "Cosas por hacer". Antes esa
  // lista mezclaba lo de esta tarde con lo de dentro de tres semanas, y hoy no
  // aparecía por ningún lado pese a que la tarjeta lo prometía.
  const { hoy: tareasHoy, resto: tareasResto } = useMemo(
    () => selectTodayTasks(pendingTasks, hoy),
    [pendingTasks, hoy],
  )

  // El mensaje de calma, solo con el día vacío de verdad. Cuál de las dos frases, y por qué son dos, en el selector.
  const calma = selectCalmaDelDia({
    planesHoy: todayEvents.length,
    tareasHoy: tareasHoy.length,
    cumplesHoy: cumplesHoy.length,
    tareasPendientes: pendingTasks.length,
    itemsPendientes: pendingItems.length,
  })
  // **Ni una frase de calma mientras carga** (28-12-2026): la familia llega antes que lo demás, y con los planes y los
  // cumpleaños todavía de camino el día parecía vacío; salía «Hoy pinta tranquilo» y al poco lo sustituía el cumpleaños.
  const calmMessage = isLoading ? null : calma === 'total' ? t.inicio.calmaTotal : calma === 'sinAgenda' ? t.inicio.sinAgenda : null

  // El saludo abre la tarjeta del día en lugar del rótulo en mayúsculas que había
  // ("Lo que hay que hacer hoy"): dicen lo mismo y son cercanos. **La fecha ya no
  // va aquí sino en la cabecera de la app** (`TopBar`, donde en las demás pantallas
  // pone su nombre), y en su renglón, bajo el saludo, va el tiempo de hoy.
  //
  // Solo en el navegador: /home se prerenderiza, así que el HTML servido llevaría
  // el día del build y la hora del build. Hasta que hidrata se deja el hueco, para
  // que nada salte.
  const ahora = useIsClient() ? new Date() : null

  // «Lo demás por hacer» no repite lo que el detalle de la semana ya enseña: lo cuenta (27-12-2026).
  const diaDeLaSemana = ahora ? diaElegidoDeLaSemana(ahora, diaTocado) : null
  const { resto: tareasDebajo, delDia: tareasArriba } = diaDeLaSemana
    ? tareasFueraDelDia(tareasResto, diaDeLaSemana)
    : { resto: tareasResto, delDia: 0 }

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
      <div className="max-w-lg mx-auto px-4 pt-5 pb-6 space-y-6 lg:max-w-5xl lg:px-6 lg:pt-6 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-5 lg:items-start lg:[&>*:last-child:nth-child(even)]:col-span-2">
        {/* **La tarjeta de hoy es una sola superficie blanca** (24-12-2026): arriba una cabecera corta —el saludo,
            en pequeño, el tiempo y el `+`— y debajo, separados por filetes, los planes, las tareas y las
            comidas de hoy. Era una tarjeta crema con degradado, una casita con sol y un saludo en grande que se
            llevaban lo mejor de la pantalla para no decir nada que no dijera ya la barra de arriba (la fecha) y
            el propio contenido. Ahora lo primero que se ve de la pantalla son los planes. */}
        <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm lg:col-span-2">
          <div className="px-4 py-3 lg:px-6 lg:py-5">
            {/* **La cabecera**: el saludo, en pequeño, y el tiempo (en el móvil, en su fila; ver abajo). Desde `lg`, el saludo, el tiempo y la línea de
                «Siguiente», que ocupa lo que sobra. **El `+` de apuntar vuelve aquí, a la derecha** (24-12-2026, «da de alta
                muchas cosas»): es lo primero que se busca, arriba. Con `-my-2` en el móvil mide sus 44 px y solo
                agranda la cabecera 8 px (se come casi todo el relleno de la tarjeta, y le deja 4 px de aire). El alto mínimo del saludo es lo que impide
                que salte al hidratar. */}
            {/* **En el móvil, dos filas** (27-12-2026): arriba el saludo y el `+`, y debajo el tiempo, de lado a lado
                (`TiempoDeHoy`). La rejilla es del móvil; el `div` del saludo y el tiempo es `contents` ahí, para que
                los dos caigan en ella, y vuelve a ser una caja desde `lg`, donde todo sigue en una línea. */}
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 lg:flex lg:gap-6">
              <div className="contents lg:flex lg:min-w-0 lg:flex-shrink-0 lg:flex-nowrap lg:items-center lg:gap-4">
                <div className="col-start-1 row-start-1 min-h-5 lg:min-h-8">
                  {/* El saludo en tinta y en negrita (27-12-2026: fue verde de marca, que desde la revisión visual se
                      reserva para lo que se toca). La ciudad del tiempo ya no va aquí sino delante de las
                      temperaturas, a cualquier ancho (`TiempoDeHoy`). */}
                  {ahora && (
                    <p className="text-sm font-bold text-ink leading-tight lg:text-xl">
                      {getGreeting(ahora, t.inicio.saludo)}
                    </p>
                  )}
                </div>
                <TiempoDeHoy
                  ciudad={ciudad}
                  dia={tiempoSemana[hoy]}
                  horas={horasSemana[hoy]}
                  events={todayEvents}
                  onVerDetalle={() => setTiempoDeHoyAbierto(true)}
                  className="col-span-2 row-start-2"
                />
              </div>

              <ResumenDelDia events={todayEvents} ahora={ahora} />

              <BotonAlta
                onClick={() => setAltaAbierta(true)}
                label={t.inicio.alta.boton}
                conTexto
                aria-haspopup="dialog"
                className="col-start-2 row-start-1 -my-2 ml-auto lg:my-0"
              />
            </div>
          </div>

          <TodayBirthdays cumples={cumplesHoy} onOpen={abrirCumple} />

          {/* Los bloques que haya, con filetes entre ellos. En escritorio se reparten **en columnas del mismo
              ancho** (`grid-flow-col`: tantas como bloques) y los filetes pasan a ser verticales. `empty:hidden`
              apaga el recuadro cuando ningún bloque tiene nada que decir —un día solo con un cumpleaños—. */}
          <div className="divide-y divide-hairline border-t border-hairline empty:hidden lg:grid lg:grid-flow-col lg:auto-cols-[minmax(0,1fr)] lg:divide-x lg:divide-y-0">
            <TodayEvents events={todayEvents} kids={kids} members={members} calmMessage={calmMessage} onOpen={setEventoAbierto} onApuntar={() => apuntarPlan()} ahora={ahora} />
            <TodayTasks tasks={tareasHoy} kids={kids} members={members} onToggle={handleTaskToggle} onEdit={tareaAMano.editar} />
            <TodayMealsRow meals={todayMeals} />
          </div>
        </div>

        {/* Pegado a la tarjeta del día porque es lo que más caduca —valga la palabra— de todo lo que hay
            debajo: un DNI vencido estropea el viaje del mes que viene, y la compra puede esperar al scroll. */}
        <ExpiringDocs docs={papeles} />

        {/* **La semana que viene, como una semana** (24-12-2026): siete celdas con el tiempo y lo que hay cada día, y
            debajo el detalle del día elegido, que arranca en hoy sin repetir esta tarjeta. Sustituye a «Mañana», «Próximos días» y
            «Próxima semana», tres listas que había que leer enteras para saber cómo estaba la semana. */}
        {ahora && (
          <div id="semana-de-inicio" className="scroll-mt-16 lg:col-span-2">
            <SemanaDeInicio
              ahora={ahora}
              events={eventosSemana}
              cumples={cumplesSemana}
              tasks={pendingTasks}
              tiempo={tiempoSemana}
              horas={horasSemana}
              kids={kids}
              members={members}
              onOpen={setEventoAbierto}
              onToggleTask={handleTaskToggle}
              onEditTask={tareaAMano.editar}
              tocado={diaTocado}
              onTocar={setDiaTocado}
              onApuntar={apuntarPlan}
            />
          </div>
        )}

        {/* Solo mientras nadie haya activado los avisos en este móvil. */}
        <ActivarAvisos />

        {/* Lo que se toca a diario. **En el móvil**, las tareas justo bajo la semana (que dice que algo vence,
            no qué), y los cumpleaños pegados a la compra. **En escritorio** el orden de siempre —la compra, las
            tareas al lado y los cumpleaños debajo— con `order`; `empty:hidden` apaga el hueco de una sección
            que no pinta nada. */}
        <div className="empty:hidden lg:order-2"><HomeTasks pendingTasks={tareasDebajo} enLaSemana={diaDeLaSemana && tareasArriba > 0 ? { dia: diaDeLaSemana, cuantas: tareasArriba } : null} onToggle={handleTaskToggle} onEdit={tareaAMano.editar} /></div>
        <div className="empty:hidden lg:order-1">
          <PendingItems
            items={pendingItems}
            onToggle={toggleListItem}
            onAdd={cestaDestino ? () => setCestaAbierta(cestaDestino.id) : undefined}
            onDictar={compra && vozCompra.dictado.soportado ? abrirDictadoCompra : undefined}
            cestaLabel={cestaDestino?.name}
            principal={cestaDestino?.id}
          />
        </div>
        <div className="empty:hidden lg:order-3"><UpcomingBirthdays cumples={cumplesProximos} onOpen={abrirCumple} /></div>
      </div>

      {/* Un solo formulario para **abrir** un plan y para **apuntar uno** desde el
          `+` de la tarjeta, y no dos: cada `EventSheet` pinta sus campos con ids
          fijos (`#event-title`), y dos en la misma página los repetirían.

          La `key` cuelga del evento para que el formulario arranque con lo que
          tiene ese plan y no con lo del anterior, igual que en el calendario. Al
          crear, el día es hoy desde el `+` de la tarjeta («Apuntar para hoy») y el
          elegido desde «Añadir al martes 29» de «Esta semana»; la `key` lleva la
          fecha para que cada uno arranque con la suya. */}
      {/* El tiempo de hoy, que abre tocar el de la cabecera: encima de la página, sin moverla ni cambiar
          el día elegido en «Esta semana». */}
      <TiempoDelDiaSheet
        open={tiempoDeHoyAbierto}
        onClose={() => setTiempoDeHoyAbierto(false)}
        dia={ahora}
        tiempo={tiempoSemana[hoy]}
        horas={horasSemana[hoy]}
        events={eventosSemana}
        ciudad={ciudad}
      />

      <EventSheet
        key={eventoAbierto ? `edit-${eventoAbierto.id}` : creandoPlan ? `crear-plan-${diaDelPlanNuevo ? getLocalDateString(diaDelPlanNuevo) : 'hoy'}` : 'sin-evento'}
        open={!!eventoAbierto || creandoPlan}
        mode={eventoAbierto ? 'edit' : 'create'}
        initial={eventoAbierto}
        defaultDate={creandoPlan ? diaDelPlanNuevo : undefined}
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
        onElegir={elegirAlta}
        onClose={() => setAltaAbierta(false)}
      />
      {tareaAMano.sheets}

      {/* El mismo sheet de la pantalla de listas, en modo crear y con la cesta
          dicha en el título. `onUpdate` y `onDelete` son de mentira porque el
          contrato los pide, pero en modo crear no hay camino que llegue a
          ellos. Fuera del contenedor de arriba por lo del `space-y`, como los
          otros dos. */}
      <ItemSheet
        open={cestaAbierta !== null}
        mode="create"
        titulo={cestaDelFormulario ? t.inicio.anadirA(cestaDelFormulario.name) : undefined}
        aviso={cestaDelFormulario && lists.length > 1 ? t.inicio.cesta.vaA(cestaDelFormulario.name) : undefined}
        listaPorDefecto={cestaDelFormulario?.id}
        destinos={cestaAbierta && !cestaDelFormulario ? lists : undefined}
        onDestino={setCestaAbierta}
        historial={historialItems}
        onClose={() => setCestaAbierta(null)}
        onCreate={draft => cestaDelFormulario ? createListItem(cestaDelFormulario.id, draft) : Promise.resolve(false)}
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

    </>
  )
}
