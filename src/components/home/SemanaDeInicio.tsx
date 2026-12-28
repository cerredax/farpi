'use client'

import { format, isSameDay, startOfDay } from 'date-fns'
import { Plus } from 'lucide-react'
import { DayPanel } from '@/components/calendar/DayPanel'
import { MonthGrid } from '@/components/calendar/MonthGrid'
import { HomeSection } from '@/components/ui/HomeSection'
import { SectionLink } from '@/components/ui/SectionLink'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { ROUTES } from '@/lib/constants'
import { getLocalDateString } from '@/lib/date-utils'
import { diaElegidoDeLaSemana, diasDeLaSemanaDeInicio } from '@/lib/inicio'
import { SIN_HORAS, SIN_TIEMPO, type TiempoPorDia, type TiempoPorHora } from '@/lib/tiempo'
import type { Child, Event, FamilyMember, Task } from '@/types'

interface SemanaDeInicioProps {
  /** El reloj de la pantalla: nada de aquí se pinta antes de hidratar, que el HTML servido llevaría el día del build. */
  ahora: Date
  /** Todo el calendario menos los cumpleaños, que van aparte como en el calendario. */
  events: Event[]
  cumples: Event[]
  tasks: Task[]
  tiempo?: TiempoPorDia
  /** Las horas de los cuatro primeros días, para los tramos de lluvia del detalle. */
  horas?: TiempoPorHora
  kids: Child[]
  members: FamilyMember[]
  onOpen: (event: Event) => void
  onToggleTask: (id: string) => void
  onEditTask?: (task: Task) => void
  /**
   * El día tocado, o `null` si no se ha tocado ninguno (entonces es hoy). Lo guarda `HomeView` y no esta
   * sección (27-12-2026): «Lo demás por hacer» lo necesita para no repetir las tareas que ya enseña el detalle.
   */
  tocado: Date | null
  onTocar: (dia: Date) => void
  /** La ciudad del tiempo, para que el detalle de hoy diga de dónde es y dónde se cambia. */
  ciudad?: string
  /** Apuntar un plan en el día elegido: abre el formulario del plan con esa fecha. */
  onApuntar?: (dia: Date) => void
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
 * **Arranca en hoy, sin repetir la tarjeta de arriba** (28-12-2026). Arrancaba en mañana, porque hoy ya
 * está entero en la tarjeta, y mañana salía marcado en la semana sin que nadie lo hubiera tocado: se leía
 * como si fuera hoy. Ahora el marcado es hoy, y su detalle (`sinLoDeHoy`) se queda con lo que la tarjeta
 * no dice —el tiempo, los festivos y quién falta—. Tocar otro día cambia el detalle.
 *
 * Son **siete días desde hoy** y no la semana de lunes a domingo: un sábado, esta última enseñaría
 * dos días y cinco ya pasados. Más allá de la semana está el calendario, a un toque.
 *
 * **El enlace del pie dice qué día abre** (27-12-2026): «Ver el sábado 20 en el calendario», y lo abre en
 * la vista Día con esa fecha (`/calendar?dia=…`). Era «Ver calendario», que llevaba a la semana de hoy
 * y obligaba a buscar otra vez el día que ya se tenía elegido. La entrada normal al calendario —la barra
 * de navegación, y «Ver calendario» de la tarjeta de hoy— sigue abriendo la vista de siempre.
 */
export function SemanaDeInicio({ ahora, events, cumples, tasks, tiempo = SIN_TIEMPO, horas = SIN_HORAS, kids, members, onOpen, onToggleTask, onEditTask, tocado, onTocar, ciudad, onApuntar }: SemanaDeInicioProps) {
  const tt = useT()
  const t = tt.inicio
  const locale = localeDeFechas(useIdioma())
  const hoy = startOfDay(ahora)
  const dias = diasDeLaSemanaDeInicio(ahora)
  // Si la pantalla pasa la medianoche abierta, lo elegido puede salirse de la semana: vuelve a hoy.
  const elegido = diaElegidoDeLaSemana(ahora, tocado)
  const diaEscrito = format(elegido, tt.calendario.formatos.diaYNumero, { locale })

  return (
    <HomeSection
      label={t.semana.titulo}
      footer={
        <SectionLink href={`${ROUTES.calendar}?dia=${getLocalDateString(elegido)}`}>
          {t.verDiaEnCalendario(diaEscrito)}
        </SectionLink>
      }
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
        horas={horas[getLocalDateString(elegido)]}
        kids={kids}
        members={members}
        onEdit={onOpen}
        onToggleTask={onToggleTask}
        onEditTask={onEditTask}
        ciudad={ciudad}
        sinLoDeHoy
      />
      {/* **Apuntar en el día elegido, junto a su detalle** (27-12-2026). El `+` de arriba apunta para hoy, y quien
          había tocado el martes 29 lo pulsaba y el formulario proponía el domingo 27. Con hoy elegido no sale: ya
          está el de arriba. Abre el formulario del plan directamente, con la fecha puesta. */}
      {onApuntar && !isSameDay(elegido, hoy) && (
        <div className="border-t border-hairline px-4">
          <button
            type="button"
            data-apuntar-en-el-dia
            onClick={() => onApuntar(elegido)}
            className="group inline-flex min-h-11 items-center gap-1.5 -mx-1 rounded-lg px-1 text-sm font-semibold text-primary-strong"
          >
            <Plus size={16} strokeWidth={2.6} aria-hidden className="flex-shrink-0" />
            <span className="group-hover:underline">{t.semana.anadirAl(diaEscrito)}</span>
          </button>
        </div>
      )}
    </HomeSection>
  )
}
