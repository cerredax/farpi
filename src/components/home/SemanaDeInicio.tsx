'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { addDays, isSameDay, startOfDay } from 'date-fns'
import { DayPanel } from '@/components/calendar/DayPanel'
import { MonthGrid } from '@/components/calendar/MonthGrid'
import { HomeSection } from '@/components/ui/HomeSection'
import { SectionLink } from '@/components/ui/SectionLink'
import { useT } from '@/lib/i18n/contexto'
import { getLocalDateString } from '@/lib/date-utils'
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
  /** Abre el menú de apuntar algo (un plan, una tarea o algo de la compra). */
  onAlta: () => void
}

/** Cuántos días enseña la tira: hoy y los seis siguientes. */
const DIAS_DE_LA_SEMANA = 7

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
export function SemanaDeInicio({ ahora, events, cumples, tasks, tiempo = SIN_TIEMPO, kids, members, onOpen, onToggleTask, onAlta }: SemanaDeInicioProps) {
  const t = useT().inicio
  const hoy = startOfDay(ahora)
  const dias = Array.from({ length: DIAS_DE_LA_SEMANA }, (_, i) => addDays(hoy, i))
  const [seleccion, setSeleccion] = useState<Date>(() => addDays(hoy, 1))
  // Si la pantalla pasa la medianoche abierta, lo elegido puede salirse de la semana: vuelve a mañana.
  const elegido = dias.find(d => isSameDay(d, seleccion)) ?? dias[1]

  return (
    <HomeSection
      label={t.semana.titulo}
      // El `+` de apuntar vive en la agenda (24-12-2026), no en la tarjeta de hoy: es donde se mira lo que hay
      // apuntado y donde se echa en falta algo que apuntar. Mismo botón discreto que el de la compra.
      accion={
        <span className="-my-2 -mr-2 flex items-center">
          <button
            type="button"
            onClick={onAlta}
            aria-label={t.alta.boton}
            aria-haspopup="dialog"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink"
          >
            <Plus size={17} strokeWidth={2.6} />
          </button>
        </span>
      }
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
        onSelectDay={setSeleccion}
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
      />
    </HomeSection>
  )
}
