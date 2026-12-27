'use client'

import { startOfDay } from 'date-fns'
import { DayPanel } from '@/components/calendar/DayPanel'
import { MonthGrid } from '@/components/calendar/MonthGrid'
import { HomeSection } from '@/components/ui/HomeSection'
import { SectionLink } from '@/components/ui/SectionLink'
import { useT } from '@/lib/i18n/contexto'
import { getLocalDateString } from '@/lib/date-utils'
import { diaElegidoDeLaSemana, diasDeLaSemanaDeInicio } from '@/lib/inicio'
import { SIN_TIEMPO, type TiempoPorDia } from '@/lib/tiempo'
import type { Child, Event, FamilyMember, Task } from '@/types'

interface SemanaDeInicioProps {
  /** El reloj de la pantalla: nada de aquí se pinta antes de hidratar, que el HTML servido llevaría el día del build. */
  ahora: Date
  /** Todo el calendario menos los cumpleaños, que van aparte como en el calendario. */
  events: Event[]
  cumples: Event[]
  tasks: Task[]
  tiempo?: TiempoPorDia
  kids: Child[]
  members: FamilyMember[]
  onOpen: (event: Event) => void
  onToggleTask: (id: string) => void
  onEditTask?: (task: Task) => void
  /**
   * El día tocado, o `null` si no se ha tocado ninguno (entonces es mañana). Lo guarda `HomeView` y no esta
   * sección (27-12-2026): «Lo demás por hacer» lo necesita para no repetir las tareas que ya enseña el detalle.
   */
  tocado: Date | null
  onTocar: (dia: Date) => void
  /** La ciudad del tiempo, para que el detalle de hoy diga de dónde es y dónde se cambia. */
  ciudad?: string
}

/**
 * **Lo que viene, como una semana y no como una lista** (24-12-2026).
 *
 * Eran tres cajas —«Mañana», «Próximos días» y «Próxima semana»— con un plan por fila, y para saber
 * cómo está la semana había que leerlas enteras y sumar. Ahora son siete celdas, **las mismas del
 * mes del calendario** (`MonthGrid` con `dias`): cada día lleva su tiempo, los puntos de lo que tiene
 * y la franja de quien falta, y de un vistazo se ve dónde está cargada la semana y dónde hay hueco.
 * Debajo, el detalle del día elegido (`DayPanel`, el mismo del calendario: festivo, quién no está,
 * cumpleaños, planes con su hora y tareas).
 *
 * **Arranca en mañana y no en hoy**: hoy ya está entero en la tarjeta de arriba, y lo que se
 * pregunta al acostarse (y a media tarde, cuando ya no queda nada de hoy) es qué hay mañana. Tocar
 * otro día —o hoy— cambia el detalle. Es lo que hacía la caja de «Mañana» al subir de noche, sin
 * tener que decidir cuándo sube.
 *
 * Son **siete días desde hoy** y no la semana de lunes a domingo: un sábado, esta última enseñaría
 * dos días y cinco ya pasados. Más allá de la semana está el calendario, a un toque.
 */
export function SemanaDeInicio({ ahora, events, cumples, tasks, tiempo = SIN_TIEMPO, kids, members, onOpen, onToggleTask, onEditTask, tocado, onTocar, ciudad }: SemanaDeInicioProps) {
  const t = useT().inicio
  const hoy = startOfDay(ahora)
  const dias = diasDeLaSemanaDeInicio(ahora)
  // Si la pantalla pasa la medianoche abierta, lo elegido puede salirse de la semana: vuelve a mañana.
  const elegido = diaElegidoDeLaSemana(ahora, tocado)

  return (
    <HomeSection
      label={t.semana.titulo}
      footer={<SectionLink href="/calendar">{t.verCalendario}</SectionLink>}
    >
      <MonthGrid
        currentMonth={hoy}
        dias={dias}
        selectedDay={elegido}
        events={events}
        tasks={tasks}
        kids={kids}
        members={members}
        tiempo={tiempo}
        onSelectDay={onTocar}
        onOpenEvent={onOpen}
      />
      <DayPanel
        key={getLocalDateString(elegido)}
        day={elegido}
        events={events}
        cumples={cumples}
        tasks={tasks}
        tiempo={tiempo[getLocalDateString(elegido)]}
        kids={kids}
        members={members}
        onEdit={onOpen}
        onToggleTask={onToggleTask}
        onEditTask={onEditTask}
        ciudad={ciudad}
      />
    </HomeSection>
  )
}
