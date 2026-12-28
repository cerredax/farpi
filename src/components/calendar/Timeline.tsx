'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { format, isSameDay, isToday, isWeekend } from 'date-fns'
import { Armchair, Cake, ChevronDown, ChevronLeft, ChevronRight, Droplet, Palmtree } from 'lucide-react'
import { eventColor, fondoDePersona, fondoDePersonaApagado, resolveAssignee } from '@/lib/assignees'
import { eventCoversDay, eventoYaPasado, holidayName, isBirthday, isHoliday, isVacation } from '@/lib/events'
import { finDeAusencia, periodoDeAusencia, tramosDeAusencia } from '@/lib/ausencias'
import { selectTareasDelDia } from '@/lib/selectors'
import { getLocalDateString } from '@/lib/date-utils'
import { columnasALaVista, partirEventosDelDia, primeraALaVista, rangoHorario, repartirSolapados, type BloqueDia } from '@/lib/timeline'
import { capitalize } from '@/lib/text'
import { useSwipe } from '@/hooks/useSwipe'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { estadoDelTiempo, LLUVIA_POR_HORAS, lluviaDelEje, SIN_HORAS, SIN_TIEMPO, type TiempoPorDia, type TiempoPorHora } from '@/lib/tiempo'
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
 * Las que se ven, **enteras** (`columnasALaVista`): el eje se reparte entre ellas y el
 * desplazamiento se ajusta a una columna, y encima va una tira con los siete días que dice
 * cuáles están a la vista y lleva a cualquiera.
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
 * hora) y en el móvil ningún control baja de 44 px. **Son 88 y no 44** (27-12-2026): con 44
 * por hora, una cita sin hora de fin (se dibuja de 45 minutos) medía 33 px y un toque en su
 * borde abría el alta de la franja de debajo en vez de la cita. Con 88, **media hora mide
 * 44 px**: una cita de treinta minutos o más se toca entera con su tamaño de verdad, sin
 * zonas invisibles que se coman las de al lado. El día no entra en la pantalla de un
 * teléfono y la página se desliza hacia abajo, que es lo que hace cualquier calendario del
 * móvil. Escritorio se queda con los 28 px de arriba.
 */
const ALTO_HORA_MINIMO_MOVIL = 88

/**
 * Lo que mide una cita muy corta en el móvil, en minutos del eje: los 44 px de suelo de un
 * bloque (`--alto-bloque-minimo`) son media hora con `ALTO_HORA_MINIMO_MOVIL`. Una de quince
 * minutos se dibuja así de alta, y para repartir el ancho cuenta como de treinta: si otra
 * empieza al acabar ella, se ponen al lado en vez de taparse (`repartirSolapados`).
 */
const MINUTOS_DE_UN_BLOQUE_MINIMO_MOVIL = 30

/**
 * **En el móvil, al abrir el eje con hoy dentro, la página baja hasta que la línea de «ahora»
 * queda como mucho a esta fracción de la altura de la pantalla** (contada desde arriba).
 * Con el suelo de 88 px por hora el eje mide ~1.300 px y la página se desliza: sin esto, a
 * las seis de la tarde la línea caía justo detrás de la barra de abajo y había que ir a
 * buscarla. Es `0,55` y no el centro para bajar lo menos posible: lo que se baja es la
 * cabecera de los días con su tiempo, y a las dos de la tarde basta con ~130 px.
 */
const AHORA_COMO_MUCHO_A = 0.55

/**
 * Alto mínimo de un bloque, para que una cita de quince minutos se pueda pulsar: **44 px en el
 * móvil** (el mínimo de toque de la casa) y 28 desde `lg`, donde se apunta con el ratón. Va en
 * la variable `--alto-bloque-minimo` que fija la rejilla del eje, como `--alto-hora`.
 */
const ALTO_MINIMO_BLOQUE_MOVIL = 44
const ALTO_MINIMO_BLOQUE_ESCRITORIO = 28

/**
 * El día que se enseña siempre, aunque no haya nada a esas horas: de siete a diez de
 * la noche como mínimo, y se estira si hay algo antes o después (`rangoHorario`
 * recortaría el eje a lo que hay y dejaría una semana con huecos cortados).
 */
const DIA_VISIBLE = { inicio: 7 * 60, fin: 22 * 60 }

/** Ancho del canal de las horas, a la izquierda del eje. */
const CANAL_HORAS = 56

/**
 * El canal **de la vista Día con el tiempo por horas desplegado**: la hora y, bajo ella, el dibujo,
 * la temperatura y el porcentaje de lluvia con su gota (`🌧️ 9° 💧60 %`, ~77 px; el peor caso,
 * `🌧️ -10° 💧100 %`, mide 95 px y deja 8 de margen a la derecha, como las horas: de ahí los 104).
 * **Plegado de partida** (27-12-2026): diecisiete filas de dibujo, grados y porcentaje pesaban más
 * que los planes y se comían 48 px de la columna. Plegado, la lluvia se dice en la columna (la banda
 * y su porcentaje, como en la semana) y lo demás está a un toque, en «Por horas».
 * En la semana no se ensancha: hay siete columnas que se llevarían ese ancho y cada una dice el
 * tiempo de su día en la cabecera.
 */
const CANAL_HORAS_CON_TIEMPO = 104

/** Ancho mínimo de la columna de un día, para que un título se lea. */
const ANCHO_MINIMO_COLUMNA = 110

/**
 * **El mínimo en el móvil, 96 px** (28-12-2026). Con 110, tres días pedían 386 px de eje (más el canal), y solo
 * cabían a partir de 388 px de pantalla: en un Android de 360 o 384 px, o en un iPhone de 375, la semana se veía
 * de dos en dos días. Con 96 caben tres desde unos 346 px; a 360 cada columna mide ~101 px. En escritorio sigue el
 * de siempre: allí decide si caben los siete o hay que deslizar, y no se toca por debajo de `lg` ni al revés.
 */
const ANCHO_MINIMO_COLUMNA_MOVIL = 96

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

/**
 * Desde cuántos minutos un bloque tiene alto para **dos líneas de título** y la de la hora debajo:
 * con el suelo de escritorio (una hora de ~34 px a 900 de alto) hora y media se queda corta y cortaba
 * la segunda línea por la mitad; dos horas caben en todos los altos.
 */
const MINUTOS_PARA_DOS_LINEAS = 120

function EventBlock({ bloque, desde, kids, members, onEdit, amplio }: {
  bloque: BloqueDia
  desde: number
  kids: Child[]
  members: FamilyMember[]
  onEdit: (event: Event) => void
  /** La vista Día: una sola columna, con ancho para un título más grande. */
  amplio: boolean
}) {
  const t = useT().comun
  const { event, inicio, fin, columna, columnas } = bloque
  const color = eventColor(event, members, kids)
  const asignado = resolveAssignee(event, members, kids)

  // En unidades de `--alto-hora`, que la fija el contenedor según lo que quepa.
  const top = `calc(var(--alto-hora) * ${((inicio - desde * 60) / 60).toFixed(4)})`
  const alto = `max(calc(var(--alto-hora) * ${((fin - inicio) / 60).toFixed(4)}), var(--alto-bloque-minimo))`
  const hora = format(new Date(event.start_at), 'HH:mm')
  // Lo que no es de nadie dice "Familia", como en la lista y en la celda del mes.
  const quien = asignado?.name ?? t.familia
  const ancho = 100 / columnas
  // Un bloque que ya ha acabado: el mismo color, más suave, y el título en gris.
  const pasado = eventoYaPasado(event, new Date())
  const largo = fin - inicio >= MINUTOS_PARA_DOS_LINEAS
  // La hora al lado del título en la vista Día. **En el móvil, solo con la columna entera**: a media
  // columna (dos citas a la vez) se comía el título («Reunió…»), y en los 44 px de suelo caben las dos
  // líneas. Desde `lg` sigue al lado siempre: allí media hora mide 28 px y la segunda línea no cabe.
  const enLinea = amplio && !largo
  const compartido = columnas > 1
  const fila = !enLinea ? 'block' : compartido ? 'block lg:flex lg:min-w-0 lg:items-baseline lg:gap-2' : 'flex min-w-0 items-baseline gap-2'
  const recorteDeLaHora = !enLinea ? 'truncate' : compartido ? 'truncate lg:flex-shrink-0' : 'flex-shrink-0'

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
      {/* El título manda: en la vista Día va a 14 px (tiene la columna entera) y, en un bloque de
          dos horas o más, en dos líneas en vez de cortarse en la primera. En la vista Día, un
          bloque más corto lleva la hora **al lado** del título: debajo no cabía en los 28-33 px
          que medía una cita de media hora en escritorio y se cortaba por la mitad. */}
      <span className={fila}>
        <span className={`${largo ? 'line-clamp-2 wrap-anywhere' : 'block min-w-0 truncate'} ${
          amplio ? 'text-sm' : 'text-[12px]'
        } font-bold leading-tight ${pasado ? 'text-muted' : 'text-ink'}`}>{event.title}</span>
        {/* La hora y de quién es, **siempre**: condicionarla al alto o a la duración dejaba
            fuera el caso común, un evento sin hora de fin (se dibuja con 45 minutos por
            defecto). Si el bloque es corto, recorta `overflow-hidden`. */}
        <span className={`block ${recorteDeLaHora} ${amplio ? 'text-xs' : 'text-[11px]'} font-semibold leading-tight text-muted tabular-nums`}>
          {hora} · {quien}
        </span>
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
   * El tiempo de cada hora, por fecha (los cuatro primeros días). En la vista Día va bajo cada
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
  /**
   * El día elegido (27-12-2026): el que usan el `+`, el cambio a Día y el formulario. En la semana
   * lleva un aro verde; deslizar el eje a lo ancho **no** lo cambia, solo tocar el día en la tira
   * o en la cabecera de su columna.
   */
  seleccionado?: Date
  /** Elegir un día de la semana: lo marca y, si no se ve, lleva el eje hasta su columna. */
  onElegirDia?: (day: Date) => void
  /** Ver las tareas de un día, al tocar su «2 tareas». Sin él, el recuento es solo texto. */
  onVerTareas?: (day: Date) => void
  /**
   * Ver el tiempo de un día en breve (`TiempoDelDiaSheet`), al tocar su tiempo en la cabecera pegada de la
   * semana del móvil, donde no cabe entero.
   */
  onVerTiempo?: (day: Date) => void
  /** Si el tiempo de cada hora está desplegado en el canal (vista Día). Lo lleva `CalendarView`. */
  porHoras?: boolean
  onPorHoras?: (porHoras: boolean) => void
  /**
   * Si las tareas del día van **aparte, encima del eje** (la vista Día de un día solo con tareas): entonces
   * la franja de arriba no las cuenta, que sería decirlo dos veces.
   */
  tareasAparte?: boolean
}

/** El aro verde del día elegido, el mismo que lleva el número en la rejilla del mes. */
const ARO_ELEGIDO = 'shadow-[inset_0_0_0_2px_var(--color-primary-strong)]'

export function Timeline({ days, events, cumples, kids, members, tasks, tiempo = SIN_TIEMPO, tiempoHoras = SIN_HORAS, onEdit, onAdd, onPrev, onNext, seleccionado, onElegirDia, onVerTareas, onVerTiempo, porHoras = false, onPorHoras, tareasAparte = false }: TimelineProps) {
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
  const minimoColumna = esEscritorio ? ANCHO_MINIMO_COLUMNA : ANCHO_MINIMO_COLUMNA_MOVIL

  const hoyStr = getLocalDateString(new Date())

  const porDia = days.map(day => {
    const diaStr = getLocalDateString(day)
    const { todoElDia, conHora } = partirEventosDelDia(events, diaStr)
    return {
      day,
      // Festivos arriba del todo (`partirEventosDelDia` los deja fuera, como a las ausencias, que van en
      // `tramos`). El festivo no dice quién falta sino que ese día no hay trabajo ni colegio, y se pinta en gris.
      festivos: events.filter(e => isHoliday(e) && eventCoversDay(e, diaStr)),
      // Un cumpleaños es un día suelto, así que basta con el día de su fecha.
      cumples: cumples.filter(e => isBirthday(e) && eventCoversDay(e, diaStr)),
      todoElDia,
      // En el móvil, una cita corta ocupa lo que su suelo de 44 px y así se reparte el ancho.
      bloques: repartirSolapados(conHora, diaStr, esEscritorio ? 0 : MINUTOS_DE_UN_BLOQUE_MINIMO_MOVIL),
      // Lo atrasado se arrastra a hoy, igual que en la lista.
      tasks: selectTareasDelDia(tasks, diaStr, hoyStr),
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
  const hayHorasDelDia = (horasDelDia ?? []).length > 0
  // Plegado, el canal no dice el tiempo de cada hora y se queda en su ancho de siempre.
  const tiempoPorHoraDelDia = new Map(porHoras ? (horasDelDia ?? []).map(h => [h.hora, h]) : [])
  const canal = tiempoPorHoraDelDia.size > 0 ? CANAL_HORAS_CON_TIEMPO : CANAL_HORAS
  const reservado = 22 + (hayTiempo ? (days.length > 1 ? 3 : 1) : 0)
  const quepa = `calc((100vh - ${reservado}rem) / ${horas.length})`
  const altoHoraMovil = `max(${ALTO_HORA_MINIMO_MOVIL}px, ${quepa})`
  const altoHoraEscritorio = `max(${ALTO_HORA_MINIMO}px, ${quepa})`
  const enHoras = (n: number) => `calc(var(--alto-hora) * ${n.toFixed(4)})`
  const alto = enHoras(horas.length)

  /** El ref de la fila de días de la cabecera pegada (semana del móvil), que se mueve a lo ancho con el eje. */
  const cabeceraRef = useRef<HTMLDivElement>(null)

  /**
   * El ancho del eje y la primera columna que se ve, medidos en el navegador: con ellos se
   * reparten las columnas (`columnasALaVista`) y la tira de los siete días sabe cuáles marcar.
   * En el servidor no hay ancho y manda el CSS (110 px como mínimo y `1fr`).
   */
  const [anchoEje, setAnchoEje] = useState(0)
  const [primera, setPrimera] = useState(0)
  const medirEje = useCallback(() => {
    const eje = scrollerRef.current
    if (!eje) return
    const { cuantas, ancho } = columnasALaVista(eje.clientWidth - canal, days.length, minimoColumna)
    setAnchoEje(eje.clientWidth)
    setPrimera(primeraALaVista(eje.scrollLeft, ancho ?? 0, days.length, cuantas))
  }, [canal, days.length, minimoColumna])
  useEffect(() => {
    const eje = scrollerRef.current
    if (!eje) return
    const observador = new ResizeObserver(medirEje)
    observador.observe(eje)
    return () => observador.disconnect()
  }, [medirEje])
  const { cuantas: aLaVista, ancho: anchoColumna } = columnasALaVista(anchoEje - canal, days.length, minimoColumna)

  /**
   * **La cabecera de las columnas se queda pegada en la semana del móvil** (27-12-2026). Iba dentro del eje,
   * que se desliza a lo ancho, y un contenedor que se desliza a lo ancho no deja pegarse nada a lo alto: al
   * bajar a la tarde se iban el nombre de cada columna, su tiempo y su «2 tareas». Ahora, cuando no caben
   * los siete días (es cuando hay tira), va **fuera del eje, junto a la tira, en una sola pieza pegada**, y
   * sigue al eje a lo ancho con un `translateX` del mismo desplazamiento (`seguirAlEje`). Es compacta —el día,
   * su tiempo en corto y la casilla con las tareas—, y el tiempo entero sale al tocarlo. En escritorio, y
   * donde caben los siete, la cabecera sigue dentro del eje como siempre.
   */
  const cabeceraFuera = days.length > 1 && !!anchoColumna
  /*
   * **Y donde caben los siete** (una tableta, 1023 px), por debajo de `lg`, el eje no tiene nada que deslizar a
   * lo ancho: deja de ser un contenedor con scroll (`overflow-x-visible`) y la cabecera de siempre, con el tiempo
   * entero, se queda pegada ella misma. Solo con el eje ya medido: antes no se sabe si caben. En escritorio, igual
   * que siempre (`lg:`).
   */
  const cabeceraPegadaDentro = days.length > 1 && anchoEje > 0 && !anchoColumna
  const seguirAlEje = useCallback(() => {
    const fila = cabeceraRef.current
    const eje = scrollerRef.current
    if (fila && eje) fila.style.transform = `translateX(${-eje.scrollLeft}px)`
  }, [])
  useEffect(() => { seguirAlEje() }, [seguirAlEje, cabeceraFuera, anchoColumna])

  /**
   * **Las ausencias, una franja por periodo** (27-12-2026), que cruza las columnas de sus días con un solo
   * rótulo: «Carlos · vacaciones» en la semana y «Carlos · Vacaciones hasta el 21 de junio» en el día. Eran una
   * etiqueta por columna, la misma siete veces, y cortada en cada borde. Cada una en su fila (`carril`), por
   * encima de lo demás de todo el día, que va en la fila de debajo de la última.
   */
  const { tramos, filas: filasDeAusencias } = tramosDeAusencia(events, days.map(getLocalDateString))

  // La franja de arriba, si tiene algo que decir: las tareas no cuentan cuando van en la cabecera pegada o aparte.
  const tareasEnLaFranja = !cabeceraFuera && !tareasAparte
  const hayAlgoArriba = tramos.length > 0 || porDia.some(d => d.festivos.length > 0 || d.cumples.length > 0 || d.todoElDia.length > 0 || (tareasEnLaFranja && d.tasks.length > 0))

  /**
   * Las columnas, con **ancho mínimo**: a 390 px siete columnas saldrían a 43 px y un
   * bloque no tendría sitio ni para cuatro letras. Con 110 px se leen los títulos y
   * la semana se recorre con el dedo. Cuando no caben todas, cada una mide **lo justo para
   * que las que se ven entren enteras** (tres de 110,7 px a 390). En escritorio caben todas.
   */
  const pista = anchoColumna ? `${anchoColumna}px` : `minmax(${minimoColumna}px, 1fr)`
  const columnas = `${canal}px repeat(${days.length}, ${pista})`
  /**
   * El ancho de la rejilla, escrito y no deducido: una rejilla mide lo que su caja
   * (410 px en un móvil) y las columnas de 110 px se le salen; el canal fijo se apoya
   * en ese ancho para saber hasta dónde puede moverse. Con sitio de sobra manda el 100 %.
   */
  const anchoMinimo = canal + days.length * (anchoColumna ?? minimoColumna)

  /**
   * Llevar el eje a un día desde la tira: se desliza hasta su columna (el navegador no pasa del
   * final, así que el domingo enseña los tres últimos). Sin animación para quien la ha quitado.
   */
  function irALaColumna(i: number) {
    const eje = scrollerRef.current
    if (!eje || !anchoColumna) return
    const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    eje.scrollTo({ left: i * anchoColumna, behavior: sinMovimiento ? 'auto' : 'smooth' })
  }

  /** Si el día es el elegido. En la vista Día no se marca: el día que se ve ya es el elegido. */
  const esElegido = (day: Date) => days.length > 1 && !!seleccionado && isSameDay(day, seleccionado)

  /**
   * Al cambiar de tramo, el eje **se coloca en el día elegido** —o en hoy, o al principio de
   * la semana—: sin esto la barra se quedaba donde estaba y el cambio no se notaba.
   */
  const tramo = getLocalDateString(days[0])
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const hoy = scroller.querySelector<HTMLElement>('[data-elegido="1"]') ?? scroller.querySelector<HTMLElement>('[data-hoy="1"]')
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
   * **Espera a que el eje esté medido** (`medido`, que también cambia una sola vez): con la
   * medida llega la tira de los siete días, que mide 52 px y empujaba la línea hacia abajo
   * después de haberla colocado.
   */
  const medido = anchoEje > 0
  useEffect(() => {
    if (esEscritorio || !ahoraListo || !medido) return
    const linea = scrollerRef.current?.querySelector<HTMLElement>('[data-ahora]')
    if (!linea) return
    const dondeEsta = linea.getBoundingClientRect().top
    const comoMucho = window.innerHeight * AHORA_COMO_MUCHO_A
    if (dondeEsta > comoMucho) window.scrollBy(0, dondeEsta - comoMucho)
  }, [tramo, days.length, ahoraListo, esEscritorio, medido])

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
    // `overflow-clip` y no `hidden`: recorta igual las esquinas, pero no es un contenedor de scroll,
    // y así la tira de los días se puede quedar pegada al bajar por la página.
    <div className="overflow-clip rounded-2xl border border-line bg-white shadow-sm">
      {/* **La tira de los siete días** (27-12-2026), solo cuando no caben todos: a 390 px se ven
          tres columnas y no había forma de saber cuáles ni de ir al domingo sin arrastrar. Tres
          señales que no se confunden: **la ventana gris** son los días a la vista y se mueve con el
          eje; **el aro verde**, el día elegido, el que usan el `+` y el cambio a Día; **el salmón**,
          hoy. Tocar un día lo elige y lleva el eje a él. Cada botón mide 44 px de alto y ~53 de
          ancho. Fuera de `data-eje`: no se desliza. **Se queda pegada** bajo la cabecera del
          calendario al bajar por el eje (`top-[108px]`: los 56 de la barra de la app y los 52 de
          la cabecera pegada), para que el día que se mira no se pierda. */}
      {cabeceraFuera && anchoColumna && (
        <div data-cabecera-pegada className="sticky top-[108px] z-30 bg-white lg:hidden">
        <div
          role="group"
          aria-label={t.tiraDeLaSemana.etiqueta}
          data-tira-semana
          className="relative grid grid-cols-7 border-b border-hairline bg-white px-1.5 py-1"
        >
          <span
            aria-hidden
            data-ventana-a-la-vista
            className="pointer-events-none absolute inset-y-1 rounded-xl bg-surface transition-[left] duration-200"
            style={{
              left: `calc(0.375rem + (100% - 0.75rem) * ${primera / days.length})`,
              width: `calc((100% - 0.75rem) * ${aLaVista / days.length})`,
            }}
          />
          {days.map((day, i) => {
            const hoy = isToday(day)
            const elegido = esElegido(day)
            const visible = i >= primera && i < primera + aLaVista
            const fecha = format(day, t.formatos.celda, { locale })
            return (
              <button
                key={day.toISOString()}
                type="button"
                onClick={() => {
                  onElegirDia?.(day)
                  if (!visible) irALaColumna(i)
                }}
                aria-label={visible ? t.tiraDeLaSemana.aLaVista(fecha) : fecha}
                aria-pressed={elegido}
                data-a-la-vista={visible ? 'true' : undefined}
                className="relative flex h-11 flex-col items-center justify-center gap-0.5 rounded-xl leading-none"
              >
                <span aria-hidden className={`text-[11px] font-bold uppercase ${hoy ? 'text-hoy-strong' : 'text-muted'}`}>
                  {format(day, 'EEEEE', { locale })}
                </span>
                <span
                  aria-hidden
                  className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-extrabold tabular-nums ${
                    hoy ? 'bg-hoy text-hoy-strong' : visible ? 'text-ink' : 'text-muted'
                  } ${elegido ? ARO_ELEGIDO : ''}`}
                >
                  {format(day, 'd')}
                </span>
              </button>
            )
          })}
        </div>

        {/* La cabecera compacta de las columnas, alineada con ellas: el canal de las horas queda quieto a la
            izquierda (un hueco de su ancho) y la fila de días se mueve con el eje. En cada columna, **el día y su
            tiempo en corto** (el dibujo, la máxima y la gota si merece decirse) y, a su derecha, **la casilla con
            cuántas tareas** tiene, que abre su lista. Tocar el día lo elige y, si tiene tiempo, lo enseña entero. */}
        <div data-columnas-pegadas className="flex border-b border-hairline">
          <span aria-hidden className="flex-shrink-0" style={{ width: canal }} />
          <div className="min-w-0 flex-1 overflow-hidden">
            <div
              ref={cabeceraRef}
              className="grid"
              style={{ gridTemplateColumns: `repeat(${days.length}, ${anchoColumna}px)`, width: days.length * anchoColumna }}
            >
              {porDia.map(({ day, tasks: delDia }) => {
                const hoy = isToday(day)
                const elegido = esElegido(day)
                const fecha = format(day, t.formatos.celda, { locale })
                const tiempoDelDia = tiempo[getLocalDateString(day)]
                const conTiempo = !!tiempoDelDia && !!onVerTiempo
                return (
                  <div key={day.toISOString()} data-columna-pegada={getLocalDateString(day)} className="flex min-w-0 border-l border-hairline first:border-l-0">
                    <button
                      type="button"
                      onClick={() => {
                        onElegirDia?.(day)
                        if (conTiempo) onVerTiempo(day)
                      }}
                      aria-pressed={elegido}
                      aria-label={conTiempo ? t.tiempo.verTiempoDe(fecha) : t.elegirDia(fecha)}
                      data-elegido={elegido ? '1' : undefined}
                      className="flex h-11 min-w-0 flex-1 flex-col justify-center gap-0.5 px-1.5 text-left transition-colors hover:bg-canvas"
                    >
                      <span className="flex items-center gap-1 leading-none">
                        <span className={`text-[10px] font-bold uppercase ${hoy ? 'text-hoy-strong' : 'text-muted'}`}>
                          {format(day, 'EEE', { locale }).replace('.', '')}
                        </span>
                        <span
                          className={`flex h-5 min-w-5 items-center justify-center rounded-full px-0.5 text-xs font-extrabold tabular-nums ${
                            hoy ? 'bg-hoy text-hoy-strong' : 'text-ink'
                          } ${elegido ? ARO_ELEGIDO : ''}`}
                        >
                          {format(day, 'd')}
                        </span>
                      </span>
                      {/* «18° · 💧57 %», con el signo (27-12-2026): sin él, el número suelto no se leía como lluvia. */}
                      {tiempoDelDia && (
                        <span aria-hidden className="flex min-w-0 items-center leading-none">
                          <ChipTiempo dia={tiempoDelDia} horas={tiempoHoras[getLocalDateString(day)]} forma="columna" />
                        </span>
                      )}
                    </button>
                    {delDia.length > 0 && onVerTareas && (
                      <button
                        type="button"
                        onClick={() => onVerTareas(day)}
                        data-ver-tareas
                        aria-label={t.verTareasDelDia(delDia.length, fecha)}
                        className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded text-primary-strong hover:bg-canvas max-lg:justify-end max-lg:pr-1"
                      >
                        {/* **Pegado al borde derecho en el móvil** (28-12-2026): con columnas de 96 px, «19° · 💧58 %» mide
                            ~60 px y el botón del día deja ~40, así que el tiempo entra en este botón. Centrado, el icono
                            quedaba a 16 px de su borde y un «100 %» lo pisaba; a la derecha gana 10. El botón sigue
                            midiendo 44. */}
                        <span aria-hidden className="flex flex-col items-center gap-0.5">
                          <span className="h-3 w-3 rounded-[2.5px] border-[1.5px] border-current" />
                          <span className="text-[11px] font-extrabold leading-none tabular-nums">{delDia.length}</span>
                        </span>
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
        </div>
      )}

      {/* En la vista Día no hay cabecera de columnas (la del calendario ya dice el día),
          así que el tiempo va en su propia línea, con palabras. Sin tiempo no sale nada. **Fuera del eje y
          pegada bajo la cabecera del calendario en el móvil** (27-12-2026): al bajar a la tarde, la fecha se
          queda arriba y el «Por horas» se iba con el eje; ahora sigue junto a ella. */}
      {days.length === 1 && tiempo[getLocalDateString(days[0])] && (
        <div data-linea-del-tiempo className="sticky top-[108px] z-30 flex items-center gap-2 border-b border-hairline bg-white py-1 pl-3 pr-1 lg:static">
          <ChipTiempo dia={tiempo[getLocalDateString(days[0])]} horas={horasDelDia} forma="detalle" className="min-w-0 flex-1 py-1" />
          {/* El tiempo de cada hora, **a un toque**: plegado no se pierde nada de la lluvia, que
              va en la columna; desplegado, el canal dice el dibujo y los grados de cada hora. */}
          {hayHorasDelDia && onPorHoras && (
            <button
              type="button"
              onClick={() => onPorHoras(!porHoras)}
              aria-expanded={porHoras}
              className="flex h-11 flex-shrink-0 items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-primary-strong transition-colors hover:bg-primary-tint active:bg-primary-line"
            >
              {t.tiempo.porHoras}
              <ChevronDown size={14} strokeWidth={2.5} className={`transition-transform ${porHoras ? 'rotate-180' : ''}`} aria-hidden />
            </button>
          )}
        </div>
      )}

      {/* Las tres rejillas —días, todo el día y el eje— comparten un solo contenedor que
          se desliza a lo ancho: si no, la cabecera se quedaría quieta mientras las horas
          se mueven. `data-eje` permite nombrar este contenedor de scroll. Cuando hay que
          deslizar, **se ajusta a columnas** (`snap`): ningún día queda a medias bajo el canal. */}
      <div
        ref={scrollerRef}
        data-eje
        className={`${cabeceraPegadaDentro ? 'overflow-x-visible lg:overflow-x-auto' : 'overflow-x-auto'} ${anchoColumna ? 'snap-x snap-mandatory' : ''}`}
        onScroll={() => { medirEje(); seguirAlEje() }}
        {...desliz}
      >
      {/* Cabecera de columnas: qué día es cada una. **Solo con varias**: en la vista de un
          día la cabecera del calendario ya lo dice. */}
      {days.length > 1 && !cabeceraFuera && (
      <div
        data-cabecera-de-columnas
        className={`grid border-b border-hairline ${cabeceraPegadaDentro ? 'sticky top-[108px] z-30 bg-white lg:static' : ''}`}
        style={{ gridTemplateColumns: columnas, minWidth: anchoMinimo }}
      >
        <span className={CANAL_FIJO + ' bg-white'} style={estiloCanal(canal)} aria-hidden />
        {days.map((day, i) => {
          const hoy = isToday(day)
          const elegido = esElegido(day)
          return (
            // **El día solo en su fila** (24-12-2026), y debajo el tiempo: el dibujo **con las temperaturas**, delante
            // de ellas, y la lluvia en la tercera, solo si la hay. Centrado y apilado —día, número, dibujo, temperatura,
            // lluvia, tramo— eran seis líneas de 156 px con forma de pirámide; así son tres y 89. Alineado a la
            // izquierda, como lo que hay debajo. **Es un botón que elige el día** (27-12-2026): en escritorio no hay
            // tira, y era la única forma de decir a qué día va el `+`. Mide 44 px de alto como mínimo.
            <button
              key={day.toISOString()}
              type="button"
              onClick={() => onElegirDia?.(day)}
              aria-pressed={elegido}
              aria-label={t.elegirDia(format(day, t.formatos.celda, { locale }))}
              data-elegido={elegido ? '1' : undefined}
              className="flex min-h-11 flex-col gap-0.5 px-2 py-2 text-left transition-colors hover:bg-canvas"
              style={{ gridColumn: i + 2, gridRow: 1 }}
            >
              <div className="flex items-center gap-1.5">
                <span className={`text-[11px] font-bold uppercase tracking-widest ${hoy ? 'text-hoy-strong' : 'text-muted'}`}>
                  {capitalize(format(day, days.length === 1 ? 'EEEE' : 'EEE', { locale }))}
                </span>
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${
                    hoy ? 'bg-hoy text-hoy-strong' : 'text-ink'
                  } ${elegido ? ARO_ELEGIDO : ''}`}
                >
                  {format(day, 'd')}
                </span>
              </div>
              <ChipTiempo
                dia={tiempo[getLocalDateString(day)]}
                horas={tiempoHoras[getLocalDateString(day)]}
                forma="medio"
              />
            </button>
          )
        })}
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
            style={{ ...estiloCanal(canal), gridRow: `1 / span ${filasDeAusencias + 1}` }}
          >
            {/* El fondo va en dos capas porque el de la franja es translúcido: blanco en la
                celda, y encima el mismo `bg-canvas/50` de la fila. */}
            <span className="absolute inset-0 bg-canvas/50" aria-hidden />
            <span className="relative">{t.todoElDia}</span>
          </span>
          {/* Cada ausencia, de su primer a su último día a la vista. **El rótulo es `sticky`**: en la semana del
              móvil se ven tres columnas, y unas vacaciones que empezaron el lunes seguirían diciendo quién son
              mirando el jueves. Si sigue antes o después de lo que se ve, ese lado va recto y con su flecha. */}
          {tramos.map(({ evento, carril, desde, hasta, empezoAntes, sigueDespues }) => {
            const quien = resolveAssignee(evento, members, kids)?.name ?? tt.comun.familia
            const color = eventColor(evento, members, kids)
            const vacaciones = isVacation(evento)
            const Icono = vacaciones ? Palmtree : Armchair
            // En la semana del móvil (columnas de 110 px que se deslizan) solo el nombre: «Carlos · vacaciones» no cabe en
            // una columna y se quedaba en «Carlos ·…». El tipo lo dicen el icono y la línea, continua o discontinua.
            const rotulo = days.length === 1
              ? `${quien} · ${finDeAusencia(evento, t, locale)}`
              : anchoColumna ? quien : vacaciones ? t.ausencia.vacaciones(quien) : t.ausencia.descanso(quien)
            const continua = [empezoAntes ? t.ausencia.empezoAntes : '', sigueDespues ? t.ausencia.sigueDespues : ''].filter(Boolean).join(', ')
            return (
              <button
                key={evento.id}
                type="button"
                onClick={() => onEdit(evento)}
                data-franja-semana={evento.kind}
                data-empezo-antes={empezoAntes ? 'true' : undefined}
                data-sigue-despues={sigueDespues ? 'true' : undefined}
                aria-label={t.ausencia.editar(quien, periodoDeAusencia(evento, t, locale)) + (continua ? ` (${continua})` : '')}
                className={`mx-1 my-0.5 flex min-h-11 min-w-0 items-center border-[1.5px] text-left transition-shadow hover:shadow-sm lg:min-h-7 ${
                  vacaciones ? 'border-solid' : 'border-dashed bg-white'
                } ${empezoAntes ? 'ml-0 rounded-l-none border-l-0' : 'rounded-l-full'} ${sigueDespues ? 'mr-0 rounded-r-none border-r-0' : 'rounded-r-full'}`}
                style={{
                  gridColumn: `${desde + 2} / ${hasta + 3}`,
                  gridRow: carril + 1,
                  backgroundColor: vacaciones ? fondoDePersona(color) : undefined,
                  borderColor: `color-mix(in srgb, ${color} 55%, var(--color-ink))`,
                }}
              >
                {/* Como mucho, **el ancho de una columna**: cuando de un tramo solo se ve su último día, el rótulo cabe
                    en él y no se mete bajo el canal de las horas. La etiqueta accesible lo dice todo. */}
                <span
                  className="sticky flex min-w-0 items-center gap-1 px-2 text-[11px] font-bold text-ink"
                  style={{ left: canal + 4, maxWidth: anchoColumna ? anchoColumna - 14 : undefined }}
                >
                  {empezoAntes && <ChevronLeft size={12} strokeWidth={2.6} aria-hidden className="flex-shrink-0" />}
                  <Icono size={12} strokeWidth={2.2} aria-hidden className="flex-shrink-0" />
                  <span className="truncate">{rotulo}</span>
                </span>
                {sigueDespues && <ChevronRight size={12} strokeWidth={2.6} aria-hidden className="ml-auto mr-1 flex-shrink-0" />}
              </button>
            )
          })}
          {porDia.map(({ day, festivos, cumples: cumplesDelDia, todoElDia, tasks: delDia }, i) => (
            <div key={day.toISOString()} className="flex flex-col gap-0.5 px-1 py-1" style={{ gridColumn: i + 2, gridRow: filasDeAusencias + 1 }}>
              {/* Sin chip: la trama de la columna ya dice que es festivo; aquí queda su nombre. */}
              {festivos.map(event => holidayName(event) && (
                <span
                  key={event.id}
                  className="truncate px-1 text-[11px] font-bold uppercase tracking-wide text-muted"
                >
                  {holidayName(event)}
                </span>
              ))}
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
              {/* **En el móvil, cada plan de todo el día es un botón de 44 px de alto** (27-12-2026) con
                  la misma etiqueta de color dentro: el chip de 18 px era todo el blanco del dedo. Uno
                  encima de otro y sin solaparse; desde `lg`, el chip vuelve a ser el botón. */}
              {todoElDia.map(event => (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => onEdit(event)}
                  data-pasado={eventoYaPasado(event, new Date()) ? 'true' : undefined}
                  data-todo-el-dia
                  className="group flex min-h-11 min-w-0 items-center text-left lg:min-h-0"
                >
                  <span
                    className={`block w-full truncate rounded px-1 py-0.5 text-[11px] font-bold transition-shadow group-hover:shadow-sm ${eventoYaPasado(event, new Date()) ? 'text-muted' : 'text-ink'}`}
                    style={{ backgroundColor: `${eventColor(event, members, kids)}${eventoYaPasado(event, new Date()) ? '1A' : '33'}` }}
                  >
                    {event.title}
                  </span>
                </button>
              ))}
              {/* «2 tareas» abre las de ese día (27-12-2026): se contaban y no había forma de verlas
                  sin cambiar de vista. Con la casilla vacía delante, la misma de cada tarea. */}
              {tareasEnLaFranja && delDia.length > 0 && (onVerTareas ? (
                <button
                  type="button"
                  onClick={() => onVerTareas(day)}
                  data-ver-tareas
                  aria-label={t.verTareasDelDia(delDia.length, format(day, t.formatos.celda, { locale }))}
                  className="flex min-h-11 min-w-0 items-center gap-1 rounded px-1 text-left text-[11px] font-bold text-primary-strong hover:bg-canvas lg:min-h-0"
                >
                  <span aria-hidden className="h-2.5 w-2.5 flex-shrink-0 rounded-[2px] border-[1.5px] border-current" />
                  <span className="truncate underline decoration-1 underline-offset-2">{t.tareas(delDia.length)}</span>
                </button>
              ) : (
                <span className="px-1 text-[11px] font-bold text-muted">
                  {t.tareas(delDia.length)}
                </span>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* El eje se reparte el alto que queda y el día entra entero, sin caja con scroll propio. */}
      <div>
        {/* El relleno de arriba y abajo no es estética: la etiqueta de cada hora va centrada
            sobre su raya y la primera y la última asoman media línea fuera del eje. */}
        <div
          className="grid py-3 [--alto-hora:var(--alto-hora-movil)] [--alto-bloque-minimo:var(--alto-bloque-movil)] lg:[--alto-hora:var(--alto-hora-escritorio)] lg:[--alto-bloque-minimo:var(--alto-bloque-escritorio)]"
          style={{
            gridTemplateColumns: columnas,
            minWidth: anchoMinimo,
            ['--alto-hora-movil' as string]: altoHoraMovil,
            ['--alto-hora-escritorio' as string]: altoHoraEscritorio,
            ['--alto-bloque-movil' as string]: `${ALTO_MINIMO_BLOQUE_MOVIL}px`,
            ['--alto-bloque-escritorio' as string]: `${ALTO_MINIMO_BLOQUE_ESCRITORIO}px`,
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
                    <span aria-hidden className={`flex items-center justify-between tabular-nums ${llueve ? 'font-bold text-lluvia-strong' : 'text-muted'}`}>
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
              // `snap-start` con el margen del canal: al deslizar, cada día se detiene justo
              // a la derecha de las horas, entero.
              className={`relative snap-start ${i > 0 ? 'border-l border-hairline' : ''} ${
                isWeekend(day) || festivos.length > 0 ? 'dia-libre' : ''
              } ${isToday(day) ? 'bg-hoy/40' : ''}`}
              style={{ height: alto, gridColumn: i + 2, gridRow: 1, scrollMarginLeft: canal }}
            >
              {horas.map((hora, i) => (
                <span
                  key={hora}
                  className="absolute inset-x-0 border-t border-line"
                  style={{ top: enHoras(i) }}
                  aria-hidden
                />
              ))}

              {/* **Las horas en que llueve, como una banda** (27-12-2026) que cruza la columna por
                  debajo de los planes: se ve de un vistazo cuándo coger el paraguas sin leer un
                  número por hora. Las de `LLUVIA_POR_HORAS`, la misma regla que pone el porcentaje
                  en negrita. **Azul y una por tramo** (`tramosDeLluvia`), con su «16–19 h» arriba a
                  la izquierda: era verde de marca, el del día elegido y el de lo que se toca, y se
                  leía como «elegido» o como hueco libre. Las palabras, en la línea del día. **Si el
                  porcentaje es el mismo en todo el tramo, va aquí y una sola vez** («16–19 h · 57 %»,
                  `lluviaDelEje`); si cambia, lo dicen las horas en que cambia (abajo). */}
              {lluviaDelEje(tiempoHoras[getLocalDateString(day)]).tramos.map(tramo => {
                const desdeFila = horas.indexOf(tramo.desde)
                if (desdeFila < 0) return null
                const filas = horas.filter(h => h >= tramo.desde && h < tramo.hasta).length
                return (
                  <span
                    key={`banda-${tramo.desde}`}
                    aria-hidden
                    data-banda-lluvia={`${getLocalDateString(day)}T${String(tramo.desde).padStart(2, '0')}`}
                    className="pointer-events-none absolute inset-x-0 bg-lluvia"
                    style={{ top: enHoras(desdeFila), height: enHoras(filas) }}
                  >
                    <span className="absolute left-1 top-[3px] flex items-center gap-px text-[10px] font-bold leading-none text-lluvia-strong">
                      <Droplet className="h-2 w-2 fill-current" strokeWidth={0} />
                      {/* En un solo texto: como dos hijos de un `flex`, el espacio de delante del «·» se perdía. */}
                      <span data-lluvia-del-tramo={tramo.porcentaje ?? undefined}>
                        {t.tiempo.tramoCorto(tramo.desde, tramo.hasta)}{tramo.porcentaje !== null ? ` · ${tramo.porcentaje} %` : ''}
                      </span>
                    </span>
                  </span>
                )
              })}

              {/* El hueco vacío también sirve: pulsar una franja libre abre el formulario en
                  ese día **y a esa hora**. Va debajo de los bloques (`z-10` en ellos). Un botón
                  por hora y no uno por columna, para no medir la posición del dedo contra la
                  caja (se rompe al deslizar el eje). Cada franja mide `--alto-hora`, con suelo
                  de 88 px en móvil y de 28 px desde `lg`: `e2e/movil.spec.ts` mide los 44 px. */}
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

              {/* **La lluvia de cada hora** (los cuatro primeros días, que son los que tienen horas): una
                  gota y el porcentaje en la esquina de arriba a la derecha de cada franja. En la semana
                  y en la vista Día con el tiempo por horas plegado; desplegado lo dice el canal.
                  **Solo las horas en que merece decirse** (`LLUVIA_QUE_SE_DICE`, la regla del mes): con
                  las de 3, 4 y 5 % de cada hora se probó y la columna era una fila de números que
                  tapaba justo el 57 que se buscaba; el canal desplegado las dice todas. **Y solo donde cambia**
                  (27-12-2026, `lluviaDelEje`): tres horas al 57 % eran tres «57 %» seguidos; ahora un tramo
                  igual lo dice en su banda, y uno que sube o baja, en la primera hora y en cada cambio. Sin
                  botón: informa y ya (los de las franjas, que están debajo, la dejan pasar con `pointer-events-none`). */}
              {tiempoPorHoraDelDia.size === 0 && lluviaDelEje(tiempoHoras[getLocalDateString(day)]).etiquetas.map(h => {
                const fila = horas.indexOf(h.hora)
                if (fila < 0) return null
                return (
                  <span
                    key={`lluvia-${h.hora}`}
                    aria-hidden
                    data-lluvia-hora={`${getLocalDateString(day)}T${String(h.hora).padStart(2, '0')}`}
                    className={`pointer-events-none absolute right-1 flex items-center gap-px text-[10px] leading-none ${
                      h.lluvia >= LLUVIA_POR_HORAS ? 'font-bold text-lluvia-strong' : 'font-semibold text-muted'
                    }`}
                    style={{ top: `calc(var(--alto-hora) * ${fila} + 3px)` }}
                  >
                    <Droplet className="h-2 w-2 fill-current" strokeWidth={0} />
                    {`${h.lluvia} %`}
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
                  amplio={days.length === 1}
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
