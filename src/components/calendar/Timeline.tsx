'use client'

import { useEffect, useRef, useState } from 'react'
import { format, isToday, isWeekend } from 'date-fns'
import { Cake, Droplet } from 'lucide-react'
import { eventColor, fondoDePersona, fondoDePersonaApagado, resolveAssignee } from '@/lib/assignees'
import { eventCoversDay, eventoYaPasado, holidayName, isAbsence, isBirthday, isHoliday, isVacation } from '@/lib/events'
import { getLocalDateString } from '@/lib/date-utils'
import { partirEventosDelDia, rangoHorario, repartirSolapados, type BloqueDia } from '@/lib/timeline'
import { capitalize } from '@/lib/text'
import { useSwipe } from '@/hooks/useSwipe'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { estadoDelTiempo, LLUVIA_POR_HORAS, LLUVIA_QUE_SE_DICE, SIN_HORAS, SIN_TIEMPO, type TiempoPorDia, type TiempoPorHora } from '@/lib/tiempo'
import { ChipTiempo } from './ChipTiempo'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import type { Child, Event, FamilyMember, Task } from '@/types'

/**
 * Uno o varios días sobre un eje de horas: la vista Día y la vista Semana (una columna
 * o siete).
 *
 * **En móvil las columnas no se encogen**: a 390 px siete columnas serían de ~45 px y los
 * bloques se quedarían sin texto, así que cada una mide **al menos 110 px** y la semana se
 * recorre con el dedo (ver `ANCHO_MINIMO_COLUMNA`); a 1440 px una columna pasa de 170 px.
 * La aritmética —dónde cae cada bloque, cómo se reparten los que se pisan y qué horas
 * se pintan— es de `src/lib/timeline.ts`.
 */

/**
 * Alto mínimo de una hora del eje. El de verdad se calcula en CSS para que el día
 * entre entero; este es el suelo: por debajo de 28 px una cita de media hora no se
 * puede pulsar, y en una pantalla muy baja el eje prefiere deslizarse.
 */
const ALTO_HORA_MINIMO = 28

/**
 * El suelo **por debajo de `lg`**: cada franja es un botón (pulsarla apunta algo a esa
 * hora) y en el móvil ningún control baja de 44 px. Con él el día ya no entra entero en la
 * pantalla de un teléfono y la página se desliza hacia abajo, que es lo que hace cualquier
 * calendario del móvil. Escritorio se queda con los 28 px de arriba.
 */
const ALTO_HORA_MINIMO_MOVIL = 44

/**
 * **En el móvil, al abrir el eje con hoy dentro, la página baja hasta que la línea de «ahora»
 * queda como mucho a esta fracción de la altura de la pantalla** (contada desde arriba).
 * Con el suelo de 44 px por hora el eje mide ~1.000 px y la página se desliza: sin esto, a
 * las seis de la tarde la línea caía justo detrás de la barra de abajo y había que ir a
 * buscarla. Es `0,55` y no el centro para bajar lo menos posible: lo que se baja es la
 * cabecera de los días con su tiempo, y a las dos de la tarde basta con ~130 px.
 */
const AHORA_COMO_MUCHO_A = 0.55

/** Alto mínimo de un bloque, para que una cita de quince minutos se pueda pulsar. */
const ALTO_MINIMO_BLOQUE = 28

/**
 * El día que se enseña siempre, aunque no haya nada a esas horas: de siete a diez de
 * la noche como mínimo, y se estira si hay algo antes o después (`rangoHorario`
 * recortaría el eje a lo que hay y dejaría una semana con huecos cortados).
 */
const DIA_VISIBLE = { inicio: 7 * 60, fin: 22 * 60 }

/** Ancho del canal de las horas, a la izquierda del eje. */
const CANAL_HORAS = 56

/**
 * El canal **de la vista Día cuando hay tiempo por horas**: la hora y, bajo ella, el dibujo,
 * la temperatura y el porcentaje de lluvia con su gota (`🌧️ 9° 💧60 %`, ~77 px; el peor caso,
 * `🌧️ -10° 💧100 %`, mide 95 px y deja 8 de margen a la derecha, como las horas: de ahí los 104).
 * En la semana no se ensancha: hay siete columnas que se llevarían ese ancho y cada una dice el
 * tiempo de su día en la cabecera.
 */
const CANAL_HORAS_CON_TIEMPO = 104

/** Ancho mínimo de la columna de un día, para que un título se lea. */
const ANCHO_MINIMO_COLUMNA = 110

/**
 * El canal de las horas, **quieto** mientras la semana se recorre a lo ancho. `sticky
 * left-0` en la primera celda no basta: el bloque contenedor de un hijo de una
 * rejilla es su propia área (56 px) y no podría salir de ella. Por eso el canal
 * ocupa la rejilla **entera** (`1 / -1`) con 56 px de ancho, y las columnas de los
 * días van con su columna y su fila escritas.
 *
 * El borde derecho lo hace leer como canal y no como hueco; la primera columna del
 * día se queda sin el suyo para no pintar dos pegados.
 */
const CANAL_FIJO = 'sticky left-0 z-20 border-r border-hairline'
const estiloCanal = (ancho: number) => ({ gridColumn: '1 / -1', gridRow: 1, width: ancho }) as const

function EventBlock({ bloque, desde, kids, members, onEdit }: {
  bloque: BloqueDia
  desde: number
  kids: Child[]
  members: FamilyMember[]
  onEdit: (event: Event) => void
}) {
  const t = useT().comun
  const { event, inicio, fin, columna, columnas } = bloque
  const color = eventColor(event, members, kids)
  const asignado = resolveAssignee(event, members, kids)

  // En unidades de `--alto-hora`, que la fija el contenedor según lo que quepa.
  const top = `calc(var(--alto-hora) * ${((inicio - desde * 60) / 60).toFixed(4)})`
  const alto = `max(calc(var(--alto-hora) * ${((fin - inicio) / 60).toFixed(4)}), ${ALTO_MINIMO_BLOQUE}px)`
  const hora = format(new Date(event.start_at), 'HH:mm')
  // Lo que no es de nadie dice "Familia", como en la lista y en la celda del mes.
  const quien = asignado?.name ?? t.familia
  const ancho = 100 / columnas
  // Un bloque que ya ha acabado: el mismo color, más suave, y el título en gris.
  const pasado = eventoYaPasado(event, new Date())

  return (
    <button
      type="button"
      onClick={() => onEdit(event)}
      aria-label={`${hora} ${event.title}, ${quien}`}
      data-pasado={pasado ? 'true' : undefined}
      className="absolute z-10 overflow-hidden rounded-lg px-1.5 py-0.5 text-left transition-shadow hover:shadow-md"
      style={{
        top,
        height: alto,
        left: `calc(${columna * ancho}% + 2px)`,
        width: `calc(${ancho}% - 4px)`,
        backgroundColor: pasado ? `${color}12` : `${color}26`,
        borderLeft: `3px solid ${pasado ? `${color}66` : color}`,
      }}
    >
      <span className={`block truncate text-[12px] font-bold leading-tight ${pasado ? 'text-muted' : 'text-ink'}`}>{event.title}</span>
      {/* La hora y de quién es, **siempre**: condicionarla al alto o a la duración dejaba
          fuera el caso común, un evento sin hora de fin (se dibuja con 45 minutos por
          defecto). Si el bloque es corto, recorta `overflow-hidden`. */}
      <span className="block truncate text-[11px] font-semibold leading-tight text-muted">
        {hora} · {quien}
      </span>
    </button>
  )
}

/**
 * La raya de la hora actual. Va por debajo de los bloques (translúcidos): encima
 * cruzaba los títulos y los dejaba tachados.
 */
function AhoraLine({ minutos, desde }: { minutos: number; desde: number }) {
  return (
    <div
      data-ahora
      className="pointer-events-none absolute inset-x-0 z-0 flex items-center"
      style={{ top: `calc(var(--alto-hora) * ${((minutos - desde * 60) / 60).toFixed(4)})` }}
      aria-hidden
    >
      <span className="h-2 w-2 flex-shrink-0 rounded-full bg-danger" />
      <span className="h-[2px] flex-1 bg-danger" />
    </div>
  )
}

interface TimelineProps {
  /** Los días que se pintan, en orden. Uno en la vista Día, siete en Semana. */
  days: Date[]
  events: Event[]
  /**
   * Los cumpleaños, **aparte** porque `events` no los trae (el calendario los aparta,
   * ver `Birthdays.tsx`). Aquí se pintan en la franja de lo que no tiene hora: en Día
   * y Semana no hay bloque de cumpleaños debajo.
   */
  cumples: Event[]
  kids: Child[]
  members: FamilyMember[]
  /** Pendientes con fecha: van arriba, con lo de todo el día. */
  tasks: Task[]
  /** El tiempo de cada día, por fecha. Sin él (o sin ciudad) las columnas no llevan chip. */
  tiempo?: TiempoPorDia
  /**
   * El tiempo de cada hora, por fecha (los tres primeros días). En la vista Día va bajo cada
   * hora del eje; en la semana solo sirve para decir cuándo llueve en la cabecera de cada día.
   */
  tiempoHoras?: TiempoPorHora
  onEdit: (event: Event) => void
  /** Apuntar algo. La hora es la de la franja pulsada: con el eje delante el hueco ya dice a qué hora. */
  onAdd: (day: Date, hora?: number) => void
  /**
   * Retroceder y avanzar un tramo. El desliz vive **aquí dentro** porque el eje se
   * desplaza a lo ancho y hay que mirar dónde está su barra para saber si el dedo
   * pasa de semana o la recorre.
   */
  onPrev: () => void
  onNext: () => void
}

export function Timeline({ days, events, cumples, kids, members, tasks, tiempo = SIN_TIEMPO, tiempoHoras = SIN_HORAS, onEdit, onAdd, onPrev, onNext }: TimelineProps) {
  const tt = useT()
  const t = tt.calendario
  const locale = localeDeFechas(useIdioma())
  const scrollerRef = useRef<HTMLDivElement>(null)
  // La hora actual se lee en el cliente y se refresca cada minuto: pintada en el
  // servidor saldría con la hora del servidor y se quedaría clavada.
  const [ahora, setAhora] = useState<number | null>(null)
  useEffect(() => {
    const leer = () => {
      const d = new Date()
      setAhora(d.getHours() * 60 + d.getMinutes())
    }
    leer()
    const id = window.setInterval(leer, 60_000)
    return () => window.clearInterval(id)
  }, [])

  const ahoraListo = ahora !== null
  const esEscritorio = useMediaQuery('(min-width: 1024px)')

  const hoyStr = getLocalDateString(new Date())

  const porDia = days.map(day => {
    const diaStr = getLocalDateString(day)
    const { todoElDia, conHora } = partirEventosDelDia(events, diaStr)
    return {
      day,
      // Festivos y ausencias arriba del todo (`partirEventosDelDia` deja fuera las
      // vacaciones y aquí no hay raya de rejilla). El festivo va aparte: no dice quién
      // falta sino que ese día no hay trabajo ni colegio, y se pinta en gris. La
      // ausencia lleva el nombre de quien falta, sobre su color al 50 %.
      festivos: events.filter(e => isHoliday(e) && eventCoversDay(e, diaStr)),
      ausencias: events.filter(e => isAbsence(e) && eventCoversDay(e, diaStr)),
      // Un cumpleaños es un día suelto, así que basta con el día de su fecha.
      cumples: cumples.filter(e => isBirthday(e) && eventCoversDay(e, diaStr)),
      todoElDia,
      bloques: repartirSolapados(conHora, diaStr),
      // Lo atrasado se arrastra a hoy, igual que en la lista.
      tasks: tasks.filter(t => t.due_date && (t.due_date < hoyStr ? diaStr === hoyStr : t.due_date === diaStr)),
    }
  })

  /**
   * Un solo eje para todas las columnas, sobre lo que hay en **todas**: así se
   * comparan un martes y un jueves.
   */
  const { desde, hasta } = rangoHorario(
    [...porDia.flatMap(d => d.bloques), DIA_VISIBLE],
    days.some(d => isToday(d)) ? (ahora ?? undefined) : undefined,
  )
  const horas = Array.from({ length: hasta - desde }, (_, i) => desde + i)

  /**
   * El alto de una hora se calcula en CSS (`--alto-hora`, y las posiciones van en
   * `calc()` sobre él) para que el día entre entero sin caja con scroll propio.
   * `22rem` es lo que ocupan la cabecera de la app, la del calendario, la fila de los
   * días y el aire de la página; si no llega, manda el suelo de 28 px y se desliza. Con
   * el tiempo delante la fila de los días es más alta (las temperaturas y la lluvia bajo el
   * nombre del día: ~44 px más), y esa altura se descuenta: 3rem en la semana, 1rem en la línea
   * del día.
   */
  const hayTiempo = days.some(d => tiempo[getLocalDateString(d)])
  // El tiempo hora a hora, **solo en la vista Día**: es la que tiene una columna y ancho para decirlo.
  const horasDelDia = days.length === 1 ? tiempoHoras[getLocalDateString(days[0])] : undefined
  const tiempoPorHoraDelDia = new Map((horasDelDia ?? []).map(h => [h.hora, h]))
  const canal = tiempoPorHoraDelDia.size > 0 ? CANAL_HORAS_CON_TIEMPO : CANAL_HORAS
  const reservado = 22 + (hayTiempo ? (days.length > 1 ? 3 : 1) : 0)
  const quepa = `calc((100vh - ${reservado}rem) / ${horas.length})`
  const altoHoraMovil = `max(${ALTO_HORA_MINIMO_MOVIL}px, ${quepa})`
  const altoHoraEscritorio = `max(${ALTO_HORA_MINIMO}px, ${quepa})`
  const enHoras = (n: number) => `calc(var(--alto-hora) * ${n.toFixed(4)})`
  const alto = enHoras(horas.length)

  const hayAlgoArriba = porDia.some(d => d.festivos.length > 0 || d.ausencias.length > 0 || d.cumples.length > 0 || d.todoElDia.length > 0 || d.tasks.length > 0)
  /**
   * Las columnas, con **ancho mínimo**: a 390 px siete columnas saldrían a 43 px y un
   * bloque no tendría sitio ni para cuatro letras. Con 110 px se leen los títulos y
   * la semana se recorre con el dedo. En escritorio el mínimo no llega a aplicarse.
   */
  const columnas = `${canal}px repeat(${days.length}, minmax(${ANCHO_MINIMO_COLUMNA}px, 1fr))`
  /**
   * El ancho de la rejilla, escrito y no deducido: una rejilla mide lo que su caja
   * (410 px en un móvil) y las columnas de 110 px se le salen; el canal fijo se apoya
   * en ese ancho para saber hasta dónde puede moverse. Con sitio de sobra manda el 100 %.
   */
  const anchoMinimo = canal + days.length * ANCHO_MINIMO_COLUMNA

  /**
   * Al cambiar de tramo, el eje **vuelve al principio de la semana** —o se coloca en
   * hoy, si la semana lo tiene—: sin esto la barra se quedaba donde estaba y el
   * cambio no se notaba.
   */
  const tramo = getLocalDateString(days[0])
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const hoy = scroller.querySelector<HTMLElement>('[data-hoy="1"]')
    if (!hoy) { scroller.scrollLeft = 0; return }
    // Con `getBoundingClientRect` y no con `offsetLeft`: la columna es
    // `relative`, así que su `offsetParent` no es el contenedor que se desliza.
    scroller.scrollLeft += hoy.getBoundingClientRect().left - scroller.getBoundingClientRect().left - canal
  }, [tramo, canal])

  /**
   * **En el móvil, colocar la página en la hora actual** (ver `AHORA_COMO_MUCHO_A`). Se hace al
   * entrar en un tramo que tiene hoy y al pasar entre Día y Semana (`days.length`: la semana
   * móvil arranca hoy, así que las dos vistas empiezan en el mismo `tramo`). `ahora` se
   * refresca cada minuto y no puede arrastrar la página mientras alguien la mira, por eso no
   * depende de él sino de `ahoraListo`, que cambia una sola vez (con la hora aún sin leer no
   * hay línea que buscar). Solo baja, nunca sube: la página arranca arriba, y a media mañana
   * la línea ya está a la vista. Escritorio no lo necesita: el eje cabe en la pantalla.
   */
  useEffect(() => {
    if (esEscritorio || !ahoraListo) return
    const linea = scrollerRef.current?.querySelector<HTMLElement>('[data-ahora]')
    if (!linea) return
    const dondeEsta = linea.getBoundingClientRect().top
    const comoMucho = window.innerHeight * AHORA_COMO_MUCHO_A
    if (dondeEsta > comoMucho) window.scrollBy(0, dondeEsta - comoMucho)
  }, [tramo, days.length, ahoraListo, esEscritorio])

  /**
   * Pasar de tramo con el dedo, **cediendo el gesto al eje** mientras quede semana
   * que recorrer: solo en el borde el mismo gesto pasa a la semana de al lado.
   */
  const desliz = useSwipe(onPrev, onNext, direccion => {
    const scroller = scrollerRef.current
    if (!scroller) return true
    const margen = 4
    return direccion < 0
      ? scroller.scrollLeft <= margen
      : scroller.scrollLeft >= scroller.scrollWidth - scroller.clientWidth - margen
  })

  return (
    <div className="overflow-hidden rounded-2xl border border-surface bg-white shadow-sm">
      {/* Las tres rejillas —días, todo el día y el eje— comparten un solo contenedor que
          se desliza a lo ancho: si no, la cabecera se quedaría quieta mientras las horas
          se mueven. `data-eje` permite nombrar este contenedor de scroll. */}
      <div ref={scrollerRef} data-eje className="overflow-x-auto" {...desliz}>
      {/* Cabecera de columnas: qué día es cada una. **Solo con varias**: en la vista de un
          día la cabecera del calendario ya lo dice. */}
      {days.length > 1 && (
      <div className="grid border-b border-hairline" style={{ gridTemplateColumns: columnas, minWidth: anchoMinimo }}>
        <span className={CANAL_FIJO + ' bg-white'} style={estiloCanal(canal)} aria-hidden />
        {days.map((day, i) => {
          const hoy = isToday(day)
          return (
            // **El día solo en su fila** (24-12-2026), y debajo el tiempo: el dibujo **con las temperaturas**, delante
            // de ellas, y la lluvia en la tercera, solo si la hay. Centrado y apilado —día, número, dibujo, temperatura,
            // lluvia, tramo— eran seis líneas de 156 px con forma de pirámide; así son tres y 89. Alineado a la
            // izquierda, como lo que hay debajo.
            <div key={day.toISOString()} className="flex flex-col gap-0.5 px-2 py-2" style={{ gridColumn: i + 2, gridRow: 1 }}>
              <div className="flex items-center gap-1.5">
                <span className={`text-[11px] font-bold uppercase tracking-widest ${hoy ? 'text-hoy-strong' : 'text-muted'}`}>
                  {capitalize(format(day, days.length === 1 ? 'EEEE' : 'EEE', { locale }))}
                </span>
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${
                    hoy ? 'bg-hoy text-hoy-strong' : 'text-ink'
                  }`}
                >
                  {format(day, 'd')}
                </span>
              </div>
              <ChipTiempo
                dia={tiempo[getLocalDateString(day)]}
                horas={tiempoHoras[getLocalDateString(day)]}
                forma="medio"
              />
            </div>
          )
        })}
      </div>
      )}

      {/* En la vista Día no hay cabecera de columnas (la del calendario ya dice el día),
          así que el tiempo va en su propia línea, con palabras. Sin tiempo no sale nada. */}
      {days.length === 1 && tiempo[getLocalDateString(days[0])] && (
        <div className="border-b border-hairline px-3 py-2">
          <ChipTiempo dia={tiempo[getLocalDateString(days[0])]} horas={horasDelDia} forma="detalle" />
        </div>
      )}

      {/* Lo que no tiene hora: eventos de todo el día y tareas (vencen pero no ocurren a
          una hora). La franja solo aparece si hay algo. */}
      {hayAlgoArriba && (
        <div className="grid border-b border-hairline bg-canvas/50" style={{ gridTemplateColumns: columnas, minWidth: anchoMinimo }}>
          {/* Sin `uppercase` ni `tracking` ancho: en el canal de 56 px "TODO EL DÍA" partía en dos
              líneas. Y con las letras a su separación normal el texto mide 51 px, que con el
              margen de 8 de las horas (`pr-2`) se salía 3 por la izquierda y lo recortaba la
              tarjeta («odo el día»): `tracking-tighter` lo deja en ~46 y cabe, alineado con ellas. */}
          <span
            className={CANAL_FIJO + ' flex items-center justify-end whitespace-nowrap bg-white pr-2 text-[10px] font-bold tracking-tighter text-muted'}
            style={estiloCanal(canal)}
          >
            {/* El fondo va en dos capas porque el de la franja es translúcido: blanco en la
                celda, y encima el mismo `bg-canvas/50` de la fila. */}
            <span className="absolute inset-0 bg-canvas/50" aria-hidden />
            <span className="relative">{t.todoElDia}</span>
          </span>
          {porDia.map(({ day, festivos, ausencias, cumples: cumplesDelDia, todoElDia, tasks: delDia }, i) => (
            <div key={day.toISOString()} className="flex flex-col gap-0.5 px-1 py-1" style={{ gridColumn: i + 2, gridRow: 1 }}>
              {/* Sin chip: la trama de la columna ya dice que es festivo; aquí queda su nombre. */}
              {festivos.map(event => holidayName(event) && (
                <span
                  key={event.id}
                  className="truncate px-1 text-[11px] font-bold uppercase tracking-wide text-muted"
                >
                  {holidayName(event)}
                </span>
              ))}
              {ausencias.map(event => {
                const quien = resolveAssignee(event, members, kids)?.name ?? tt.comun.familia
                return (
                  <span
                    key={event.id}
                    className="etiqueta-persona px-1 py-0.5 text-[11px]"
                    style={{ backgroundColor: fondoDePersona(eventColor(event, members, kids)) }}
                  >
                    {isVacation(event) ? t.ausencia.vacaciones(quien) : t.ausencia.descanso(quien)}
                  </span>
                )
              })}
              {/* Los cumpleaños, después de las ausencias y antes de los planes (como bajo la
                  rejilla del mes): dicen **cómo es el día**, no algo que hacer a una hora.
                  Sin botón: se editan desde su bloque en la vista Mes. */}
              {cumplesDelDia.map(event => (
                <span
                  key={event.id}
                  className="etiqueta-persona flex items-center gap-1 px-1 py-0.5 text-[11px]"
                  data-pasado={eventoYaPasado(event, new Date()) ? 'true' : undefined}
                  style={{ backgroundColor: (eventoYaPasado(event, new Date()) ? fondoDePersonaApagado : fondoDePersona)(eventColor(event, members, kids)) }}
                >
                  <Cake size={10} strokeWidth={2.2} className="flex-shrink-0" aria-hidden />
                  <span className="truncate">{event.title}</span>
                </span>
              ))}
              {todoElDia.map(event => (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => onEdit(event)}
                  data-pasado={eventoYaPasado(event, new Date()) ? 'true' : undefined}
                  className={`truncate rounded px-1 py-0.5 text-left text-[11px] font-bold transition-shadow hover:shadow-sm ${eventoYaPasado(event, new Date()) ? 'text-muted' : 'text-ink'}`}
                  style={{ backgroundColor: `${eventColor(event, members, kids)}${eventoYaPasado(event, new Date()) ? '1A' : '33'}` }}
                >
                  {event.title}
                </button>
              ))}
              {delDia.length > 0 && (
                <span className="px-1 text-[11px] font-bold text-muted">
                  {t.tareas(delDia.length)}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* El eje se reparte el alto que queda y el día entra entero, sin caja con scroll propio. */}
      <div>
        {/* El relleno de arriba y abajo no es estética: la etiqueta de cada hora va centrada
            sobre su raya y la primera y la última asoman media línea fuera del eje. */}
        <div
          className="grid py-3 [--alto-hora:var(--alto-hora-movil)] lg:[--alto-hora:var(--alto-hora-escritorio)]"
          style={{
            gridTemplateColumns: columnas,
            minWidth: anchoMinimo,
            ['--alto-hora-movil' as string]: altoHoraMovil,
            ['--alto-hora-escritorio' as string]: altoHoraEscritorio,
          }}
        >
          {/* El canal de las horas **no se va con el desliz**: queda pegado a la izquierda y
              las columnas pasan por debajo. */}
          <div className={CANAL_FIJO + ' bg-white'} style={{ ...estiloCanal(canal), height: alto }}>
            {/* La raya de cada hora **sigue por el canal** (24-12-2026, «la separación de horas es un poco
                caótica»): sin ella la etiqueta flotaba sola y, con el tiempo en medio de cada franja, el canal
                era una columna de números alternos sin nada que dijera cuál iba con cuál. Ahora cada etiqueta
                queda **sobre su raya** (que la tapa con su fondo blanco) y lo que hay entre dos rayas es
                una franja. Es la misma raya que cruza las columnas, a la misma altura. */}
            {horas.map((hora, i) => (
              <span key={`raya-${hora}`} aria-hidden className="absolute inset-x-0 border-t border-line" style={{ top: enHoras(i) }} />
            ))}
            {horas.map((hora, i) => (
              <span
                key={hora}
                className="absolute right-0 -translate-y-1/2 bg-white pl-1 pr-2 text-[11px] font-bold leading-none text-muted"
                style={{ top: enHoras(i) }}
              >
                {String(hora).padStart(2, '0')}:00
              </span>
            ))}

            {/* El tiempo de cada hora, **en el centro de su franja** (a media altura entre su raya y
                la siguiente): ahí no pisa ni la etiqueta de esta hora ni la de la siguiente, que van
                centradas sobre sus rayas, ni siquiera con el suelo de 28 px de escritorio. Va en el
                canal y no en la columna para que no compita con los bloques. Sin botón: informa y ya. */}
            {horas.map((hora, i) => {
              const h = tiempoPorHoraDelDia.get(hora)
              const info = h ? estadoDelTiempo(h.codigo) : null
              if (!h || !info) return null
              const etiqueta = t.tiempo.deLaHora(hora, t.tiempo.estados[info.estado], h.temp, h.lluvia)
              const llueve = h.lluvia !== null && h.lluvia >= LLUVIA_POR_HORAS
              return (
                <span
                  key={`tiempo-${hora}`}
                  role="img"
                  aria-label={etiqueta}
                  title={etiqueta}
                  data-tiempo-hora={`${h.fecha}T${String(hora).padStart(2, '0')}`}
                  // **Tres columnas** (dibujo, temperatura, lluvia) y no un grupo alineado a la derecha: con `3 %`,
                  // `10 %` y `100 %` de anchos distintos, las temperaturas y las gotas de una hora a otra no caían
                  // en la misma vertical y el canal se leía desordenado. Las dos de la derecha son de ancho fijo y
                  // la del dibujo es la que mide el dibujo (un emoji ocupa más de 1 rem en algunos sistemas y se
                  // salía de su columna): como la fila se ancla a la derecha, eso solo mueve el dibujo. Suman
                  // 93 px en el peor caso, de los 96 que dejan los 104 del canal menos el margen de las horas.
                  className="pointer-events-none absolute right-2 grid -translate-y-1/2 grid-cols-[auto_1.5rem_2.875rem] items-center gap-x-0.5 whitespace-nowrap text-[11px] font-semibold leading-none text-ink"
                  style={{ top: enHoras(i + 0.5) }}
                >
                  <span aria-hidden className="text-sm leading-none">{info.emoji}</span>
                  <span aria-hidden className="text-right tabular-nums">{h.temp}°</span>
                  {/* El porcentaje de las horas en que hay alguna probabilidad (un 3 %, un 14 %), no solo de las que
                      llueve: se mira para saber cuándo sí y cuándo no. **El 0 % no se dice**: una gota con un cero no
                      aporta nada que no diga la ausencia de gota, y la tercera columna se queda vacía, con las
                      temperaturas donde estaban. Donde llueve, en negrita y de marca; el resto, apagado. */}
                  {h.lluvia !== null && h.lluvia > 0 && (
                    <span aria-hidden className={`flex items-center justify-between tabular-nums ${llueve ? 'font-bold text-primary-strong' : 'text-muted'}`}>
                      {/* La gota dice qué es ese número: junto a la temperatura, `18° 57 %` no se sabe de qué es. */}
                      <Droplet className="h-2.5 w-2.5 fill-current" strokeWidth={0} />
                      {`${h.lluvia} %`}
                    </span>
                  )}
                </span>
              )
            })}
          </div>

          {porDia.map(({ day, bloques, festivos }, i) => (
            <div
              key={day.toISOString()}
              data-hoy={isToday(day) ? '1' : undefined}
              // La misma trama que en la rejilla: sábado, domingo y festivo.
              // La columna de hoy lleva el mismo salmón que la celda de hoy en el mes, más
              // suave (40 %) porque aquí ocupa media pantalla y los bloques van encima.
              className={`relative ${i > 0 ? 'border-l border-hairline' : ''} ${
                isWeekend(day) || festivos.length > 0 ? 'dia-libre' : ''
              } ${isToday(day) ? 'bg-hoy/40' : ''}`}
              style={{ height: alto, gridColumn: i + 2, gridRow: 1 }}
            >
              {horas.map((hora, i) => (
                <span
                  key={hora}
                  className="absolute inset-x-0 border-t border-line"
                  style={{ top: enHoras(i) }}
                  aria-hidden
                />
              ))}

              {/* El hueco vacío también sirve: pulsar una franja libre abre el formulario en
                  ese día **y a esa hora**. Va debajo de los bloques (`z-10` en ellos). Un botón
                  por hora y no uno por columna, para no medir la posición del dedo contra la
                  caja (se rompe al deslizar el eje). Cada franja mide `--alto-hora`, con suelo
                  de 44 px en móvil y de 28 px desde `lg`: `e2e/movil.spec.ts` mide los 44 px. */}
              {horas.map((hora, i) => (
                <button
                  key={`apuntar-${hora}`}
                  type="button"
                  onClick={() => onAdd(day, hora)}
                  aria-label={t.apuntarAlgoALas(format(day, t.formatos.diaYMes, { locale }), `${String(hora).padStart(2, '0')}:00`)}
                  className="absolute inset-x-0"
                  style={{ top: enHoras(i), height: enHoras(1) }}
                />
              ))}

              {/* **En la semana, la lluvia de cada hora** (los tres primeros días, que son los que tienen
                  horas): una gota y el porcentaje en la esquina de arriba a la derecha de cada franja.
                  En la vista Día va en el canal, que aquí no tiene sitio (cada columna mide ~110 px).
                  **Solo las horas en que merece decirse** (`LLUVIA_QUE_SE_DICE`, la regla del mes): con
                  las de 3, 4 y 5 % de cada hora se probó y la columna era una fila de números que
                  tapaba justo el 57 que se buscaba; la vista Día las dice todas. Sin botón: informa y
                  ya (los de las franjas, que están debajo, la dejan pasar con `pointer-events-none`). */}
              {days.length > 1 && (tiempoHoras[getLocalDateString(day)] ?? []).map(h => {
                const fila = horas.indexOf(h.hora)
                if (fila < 0 || h.lluvia === null || h.lluvia < LLUVIA_QUE_SE_DICE) return null
                return (
                  <span
                    key={`lluvia-${h.hora}`}
                    aria-hidden
                    data-lluvia-hora={`${h.fecha}T${String(h.hora).padStart(2, '0')}`}
                    className={`pointer-events-none absolute right-1 flex items-center gap-px text-[10px] leading-none ${
                      h.lluvia >= LLUVIA_POR_HORAS ? 'font-bold text-primary-strong' : 'font-semibold text-muted'
                    }`}
                    style={{ top: `calc(var(--alto-hora) * ${fila} + 3px)` }}
                  >
                    <Droplet className="h-2 w-2 fill-current" strokeWidth={0} />
                    {h.lluvia}
                  </span>
                )
              })}

              {isToday(day) && ahora !== null && ahora >= desde * 60 && ahora <= hasta * 60 && (
                <AhoraLine minutos={ahora} desde={desde} />
              )}

              {bloques.map(bloque => (
                <EventBlock
                  key={bloque.event.id}
                  bloque={bloque}
                  desde={desde}
                  kids={kids}
                  members={members}
                  onEdit={onEdit}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      </div>
    </div>
  )
}
