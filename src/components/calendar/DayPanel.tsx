'use client'

import { useEffect, useRef } from 'react'
import { format, isToday, isTomorrow } from 'date-fns'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import Link from 'next/link'
import { Cake, MapPin } from 'lucide-react'
import { ROUTES } from '@/lib/constants'
import { eventColor, fondoDePersona, fondoDePersonaApagado } from '@/lib/assignees'
import { eventCoversDay, eventoYaPasado, holidayName, isAbsence, isBirthday, isHoliday, isPlan } from '@/lib/events'
import { ordenDeAusencias } from '@/lib/ausencias'
import { desplazamientoParaVer } from '@/lib/desplazamiento'
import { selectTareasDelDia } from '@/lib/selectors'
import { getLocalDateString } from '@/lib/date-utils'
import { capitalize } from '@/lib/text'
import { EventRow } from './AgendaList'
import { ChipTiempo } from './ChipTiempo'
import { DayTasks } from './DayTasks'
import { FilaAusencia } from './FilaAusencia'
import type { TiempoDeLaHora, TiempoDelDia } from '@/lib/tiempo'
import type { Child, Event, FamilyMember, Task } from '@/types'

/**
 * Qué pasa el día que acabas de tocar en la rejilla del mes.
 *
 * De dónde sale (28-08-2026): elegir un día en el móvil no hacía nada. La idea
 * era que la agenda de abajo se deslizara hasta él, pero la lista **arranca
 * siempre en hoy** y solo pinta días con algo, así que un día pasado no tenía
 * fila a la que ir y uno futuro vacío tampoco. Se comprobó tocando el 18 de
 * agosto mirando el 28: el número se ponía verde y ahí se acababa todo. Encima,
 * cuando sí había fila, el salto ocurría por debajo del pliegue, donde no se ve.
 *
 * Así que el detalle viene **al día**, pegado a la rejilla, en vez de mandar la
 * pantalla a buscarlo. Es lo que la celda del mes ya prometía por escrito
 * ("tocar el día enseña su detalle debajo") y no cumplía.
 *
 * **También en escritorio** (28-08-2026). Nació con `lg:hidden` dando por hecho
 * que allí no hacía falta —la celda escribe títulos y la agenda está en la
 * columna de al lado—, y es falso por la misma razón que en móvil: la agenda
 * arranca en hoy y solo pinta días con algo, así que elegir el 18 mirando el 28
 * pintaba el número de verde y no pasaba nada más. Ni la celda ayuda cuando el
 * día está vacío, que es justo cuando hace falta que la app conteste algo.
 *
 * Lo que sí es solo de escritorio es el salto de la agenda hasta el día (ver
 * `focusDay` en `CalendarView`): allí la lista está al lado y a la vista.
 *
 * Tampoco sale **con hoy elegido**, que es como abre la pantalla: la agenda de
 * debajo empieza justo ahí y sería decir lo mismo dos veces seguidas.
 *
 * Lo que enseña, y en este orden, que es el que ya tienen la celda del mes y la
 * franja de "todo el día" del eje: primero **cómo es el día** —festivo, quién
 * falta, de quién es el cumpleaños—, y después **qué hay que hacer** —los planes
 * con su hora y las tareas que vencen—. Un festivo cambia el día entero; una
 * cita de las seis, solo las seis.
 *
 * **Quien falta va lo primero, y en filas que se tocan** (27-12-2026): «Carlos · Vacaciones del 15 al 21 de
 * junio», entero, y la fila abre la ausencia para editarla. Era una pastilla «Carlos · vacaciones» sin fechas
 * ni botón, y en la celda del mes solo cabe un trozo de franja: el detalle es donde se dice todo.
 */
interface DayPanelProps {
  day: Date
  /** Todo el calendario menos los cumpleaños; el panel se queda con su día. */
  events: Event[]
  /** Los cumpleaños, aparte, igual que en el eje de horas. */
  cumples: Event[]
  tasks: Task[]
  /** El tiempo de ese día, si la familia tiene ciudad y el día entra en la previsión. */
  tiempo?: TiempoDelDia
  /**
   * **Las horas de ese día** (los cuatro primeros de la previsión), de las que salen los tramos de
   * lluvia. Sin ellas el detalle decía «sin detalle por horas aún» de un día que sí las tenía: el
   * panel recibía el resumen del día y no sus horas (27-12-2026).
   */
  horas?: TiempoDeLaHora[]
  kids: Child[]
  members: FamilyMember[]
  onEdit: (event: Event) => void
  onToggleTask: (id: string) => void
  /** Abrir una tarea al tocar su título. */
  onEditTask?: (task: Task) => void
  /**
   * La ciudad del tiempo. Con ella, el panel de hoy dice de dónde es la previsión y lleva a donde se
   * cambia (Ajustes → Casa): es la ciudad de la casa, no la ubicación del móvil. Solo en Inicio.
   */
  ciudad?: string
  /**
   * **Hoy, sin lo que ya dice la tarjeta de hoy** (28-12-2026, solo Inicio). La semana de Inicio arranca en hoy,
   * y la tarjeta de arriba ya enseña sus planes, sus tareas (con las atrasadas) y sus cumpleaños: el detalle
   * los repetiría justo debajo. Con hoy elegido se queda con lo que la tarjeta no dice —el tiempo, los
   * festivos y quién falta— y, si no hay nada de eso, sin el «nada apuntado», que sería falso.
   */
  sinLoDeHoy?: boolean
  /**
   * Cambia cada vez que se elige un día **tocándolo en el mes**: entonces el detalle se asoma lo justo para
   * que se vean su encabezado y sus primeras filas (`desplazamientoParaVer`). No con cualquier cambio de día:
   * las flechas de la vista Día también lo cambian, y ahí no hay que mover la pantalla.
   */
  eleccion?: number
}

/** Cuánto del detalle tiene que verse al elegir el día: el encabezado y unas dos filas. */
const PRINCIPIO_DEL_DETALLE = 160

/** Lo que hace scroll por encima del detalle: `main` en escritorio, la ventana en el móvil. */
function contenedorDeScroll(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p)
    if ((overflowY === 'auto' || overflowY === 'scroll') && p.scrollHeight > p.clientHeight) return p
  }
  return null
}

/** Asoma el principio del detalle sin mandar el mes fuera de la pantalla. */
function asomar(el: HTMLElement) {
  const caja = contenedorDeScroll(el)
  const rect = el.getBoundingClientRect()
  let techo: number
  let suelo: number
  if (caja) {
    const marco = caja.getBoundingClientRect()
    techo = marco.top + 8
    suelo = marco.bottom - 8
  } else {
    // La cabecera fija mide 56 px; la barra de abajo se mide, porque lleva el margen seguro del móvil.
    const barra = document.querySelector('[data-barra-inferior]')?.getBoundingClientRect()
    techo = 56 + 8
    suelo = (barra && barra.height > 0 ? barra.top : window.innerHeight) - 8
  }
  const top = desplazamientoParaVer({ arriba: rect.top, alto: rect.height, techo, suelo, cuanto: PRINCIPIO_DEL_DETALLE })
  if (top === 0) return
  const behavior: ScrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
  ;(caja ?? window).scrollBy({ top, behavior })
}

export function DayPanel({ day, events, cumples, tasks, tiempo, horas, kids, members, onEdit, onToggleTask, onEditTask, ciudad, sinLoDeHoy = false, eleccion }: DayPanelProps) {
  const tt = useT()
  const c = tt.calendario
  const locale = localeDeFechas(useIdioma())
  const diaStr = getLocalDateString(day)
  const hoyStr = getLocalDateString(new Date())
  const ref = useRef<HTMLElement>(null)

  // Al elegir un día en el mes. Nunca al montar (`eleccion` empieza en 0), ni con el detalle escondido: en el
  // móvil fuera de la vista Mes, y en escritorio con hoy elegido, está en `display: none` (`offsetParent` nulo).
  useEffect(() => {
    const el = ref.current
    if (!eleccion || !el || el.offsetParent === null) return
    asomar(el)
  }, [eleccion])

  const delDia = events.filter(e => eventCoversDay(e, diaStr))
  const festivos = delDia.filter(isHoliday)
  const ausencias = delDia.filter(isAbsence).sort(ordenDeAusencias)
  // Con `sinLoDeHoy`, lo que la tarjeta de hoy de Inicio ya enseña no se repite.
  const omitir = sinLoDeHoy && diaStr === hoyStr
  const cumplesDelDia = omitir ? [] : cumples.filter(e => isBirthday(e) && eventCoversDay(e, diaStr))
  // Los planes, ordenados por hora. Los de todo el día primero, como en la lista.
  const planes = omitir ? [] : delDia.filter(isPlan).sort((a, b) => {
    if (a.all_day !== b.all_day) return a.all_day ? -1 : 1
    return a.start_at.localeCompare(b.start_at)
  })
  // Lo atrasado se arrastra a hoy, igual que en la lista y en el eje de horas.
  const tareasDelDia = omitir ? [] : selectTareasDelDia(tasks, diaStr, hoyStr)

  const vacio = !omitir && festivos.length === 0 && ausencias.length === 0 && cumplesDelDia.length === 0
    && planes.length === 0 && tareasDelDia.length === 0

  const etiqueta = 'etiqueta-persona px-1.5 py-0.5 text-[11px]'

  return (
    <section ref={ref} aria-label={c.panelDelDia.queHay(format(day, c.formatos.diaYMes, { locale }))} className="border-t border-hairline px-3 py-3">
      {/* El tiempo, a la derecha del día y **envolviendo** si no cabe: a 390 px el rótulo
          con la fecha ya ocupa la mitad, y un detalle largo («Chubascos de nieve · 14°/5° ·
          85 % de lluvia») baja a su propia línea en vez de salirse. */}
      {/* Con un filete debajo (24-12-2026): separa el rótulo del día de lo que se toca —los planes y las tareas— y deja claro
          dónde hay que pulsar. Sin él, el día y el primer plan eran un solo bloque. */}
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-hairline px-1 pb-2">
        {/* «Hoy ·» o «Mañana ·» delante (27-12-2026): en Inicio el detalle arrancaba en mañana
            sin decirlo, y un «Jueves 18 de junio» a secas obligaba a hacer la cuenta. */}
        <h3 data-dia-del-panel className={`text-xs font-bold uppercase tracking-widest ${isToday(day) ? 'text-hoy-strong' : 'text-muted'}`}>
          {isToday(day) ? `${c.panelDelDia.hoy} · ` : isTomorrow(day) ? `${c.panelDelDia.manana} · ` : ''}
          {capitalize(format(day, c.formatos.dia, { locale }))}
        </h3>
        <ChipTiempo dia={tiempo} horas={horas} forma="detalle" />
      </div>
      {/* Solo desde `lg` (28-12-2026): en el móvil era una línea entera para algo que se cambia una vez. */}
      {ciudad && tiempo && isToday(day) && (
        <Link
          href={`${ROUTES.settings}?seccion=casa`}
          data-ciudad-del-tiempo
          className="-mt-1 mb-1 hidden min-h-11 items-center gap-1.5 px-1 text-xs text-muted hover:text-ink lg:flex"
        >
          <MapPin size={13} strokeWidth={2.4} aria-hidden className="flex-shrink-0" />
          <span>{tt.calendario.tiempo.deLaCiudad(ciudad)} · <span className="font-semibold text-primary-strong underline underline-offset-2">{tt.calendario.tiempo.seCambiaEnAjustes}</span></span>
        </Link>
      )}

      {/* Quien falta, lo primero: cambia el día entero para alguien, como un festivo, y es lo que la celda del
          mes no puede decir entero. */}
      {ausencias.length > 0 && (
        <div data-ausencias-del-dia>
          {ausencias.map(event => (
            <FilaAusencia key={event.id} event={event} kids={kids} members={members} onEdit={onEdit} />
          ))}
        </div>
      )}

      {(festivos.length > 0 || cumplesDelDia.length > 0) && (
        <div className="mb-1.5 flex flex-wrap gap-1 px-1">
          {/* El festivo sin color de nadie: no dice quién falta, dice que ese día
              no hay trabajo ni colegio. Igual que en el eje de horas. */}
          {festivos.map(event => (
            <span key={event.id} className="rounded-md bg-surface px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-muted">
              {holidayName(event) ?? c.festivo}
            </span>
          ))}
          {cumplesDelDia.map(event => (
            <span
              key={event.id}
              className={`${etiqueta} inline-flex items-center gap-1`}
              data-pasado={eventoYaPasado(event, new Date()) ? 'true' : undefined}
              style={{ backgroundColor: (eventoYaPasado(event, new Date()) ? fondoDePersonaApagado : fondoDePersona)(eventColor(event, members, kids)) }}
            >
              <Cake size={11} strokeWidth={2.2} className="flex-shrink-0" aria-hidden />
              {event.title}
            </span>
          ))}
        </div>
      )}

      {planes.map(event => (
        <EventRow key={event.id} event={event} kids={kids} members={members} onEdit={onEdit} />
      ))}

      <DayTasks tasks={tareasDelDia} kids={kids} members={members} hoy={hoyStr} onToggle={onToggleTask} onEdit={onEditTask} />

      {/* Un día vacío también es una respuesta, y hasta ahora no la daba: elegir
          un día sin nada se leía igual que un fallo.

          **Aquí no hay botón de apuntar** (26-10-2026). Hubo uno, con el día en su
          etiqueta, y repetía el `+` de la cabecera, que ya apunta en el día
          elegido. Para apuntar a una hora concreta quedan los huecos del eje. */}
      {vacio && <p className="px-1 py-1 text-sm text-muted">{c.panelDelDia.nadaApuntado}</p>}
    </section>
  )
}
