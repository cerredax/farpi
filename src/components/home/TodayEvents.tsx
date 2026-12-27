'use client'

import { SectionLink } from '@/components/ui/SectionLink'
import { ChevronDown, Heart } from 'lucide-react'
import { memo, useState } from 'react'
import type { Event, Child, FamilyMember } from '@/types'
import { eventColor, fondoDePersona, resolveAssignee } from '@/lib/assignees'
import { eventoYaPasado, planYaPasado, siguientePlan } from '@/lib/events'
import { cuantoFalta, duracionCorta } from '@/lib/inicio'
import { format } from 'date-fns'
import { useT } from '@/lib/i18n/contexto'

interface TodayEventsProps {
  events: Event[]
  kids: Child[]
  members: FamilyMember[]
  /**
   * Qué decir cuando no hay planes. `null` cuando el día no está vacío de
   * verdad —hay tareas que hacer— y decir que pinta tranquilo sería mentir.
   */
  calmMessage: string | null
  /** Abrir lo apuntado. Tocar un plan lo abre, igual que en el calendario. */
  onOpen: (event: Event) => void
  /** Apuntar un plan nuevo: lo ofrece el mensaje de «un día sin agenda» en escritorio. */
  onApuntar: () => void
  /**
   * La hora a la que se está mirando la pantalla, o `null` hasta que hidrata.
   * Viene de arriba, que es donde ya se calcula para el saludo: dos relojes en
   * la misma tarjeta pueden dar dos respuestas distintas al cambiar de minuto.
   */
  ahora: Date | null
}

function formatTime(dateStr: string) {
  return format(new Date(dateStr), 'HH:mm')
}

/**
 * Los planes de hoy, dentro del saludo. Van juntos porque responden a lo mismo
 * —"¿qué tenemos hoy?"— y separarlos obligaba a leer dos bloques seguidos que
 * decían casi lo mismo: el saludo ya adelantaba el próximo evento.
 */
export const TodayEvents = memo(function TodayEvents({ events, kids, members, calmMessage, onOpen, onApuntar, ahora }: TodayEventsProps) {
  const t = useT()
  const [mostrarTerminados, setMostrarTerminados] = useState(false)
  if (events.length === 0) {
    if (!calmMessage) return null
    // En escritorio la columna mide lo que la de Comidas, y un mensaje pequeño a media altura la dejaba casi vacía
    // (24-12-2026): lleva su rótulo, como las otras, y el mensaje va **centrado**, con el corazón más grande y un
    // enlace para apuntar un plan. En el móvil sigue siendo una sola fila compacta, sin enlace.
    return (
      <div className="flex flex-col lg:h-full">
        <h2 className="hidden px-4 py-2 text-xs font-bold text-muted lg:block">{t.inicio.planesDeHoy}</h2>
        <div className="flex items-center gap-2.5 px-4 py-2.5 lg:flex-1 lg:flex-col lg:justify-center lg:gap-3 lg:py-8 lg:text-center">
          <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-2xl bg-calma text-calma-strong lg:h-14 lg:w-14 lg:rounded-3xl">
            <Heart className="h-4 w-4 lg:h-7 lg:w-7" fill="currentColor" strokeWidth={2.4} />
          </span>
          <p className="min-w-0 text-sm font-bold text-ink leading-snug lg:text-base">{calmMessage}</p>
          <button
            type="button"
            onClick={onApuntar}
            className="hidden min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-primary-strong hover:bg-primary-tint lg:inline-flex"
          >
            {t.inicio.apuntarUnPlan}
          </button>
        </div>
      </div>
    )
  }

  // A media tarde, "¿qué tenemos hoy?" es sobre todo "¿qué queda?". Hasta el
  // 05-09-2026 el desayuno de las 8:00 y la cena de las 21:00 se leían igual a
  // cualquier hora, así que la tarjeta obligaba a mirar el reloj y comparar. Lo
  // que ya pasó se atenúa. El siguiente plan se distingue por el fondo, la
  // hora en verde y el título destacado.
  //
  // Sin `ahora` —el HTML de antes de hidratar— no se atenúa nada: /home se
  // prerenderiza y marcar ahí lo pasado sería marcarlo con la hora del build.
  const proximo = ahora ? siguientePlan(events, ahora) : null
  const falta = proximo && ahora ? cuantoFalta(proximo, ahora) : null
  const conHora = events.filter(event => !event.all_day)
  // Para plegar se usa el final del calendario, incluida la duración
  // estimada de un plan sin hora de fin. Empezar una cita no la esconde.
  const sePuedenPlegar = ahora !== null && conHora.length > 0 && conHora.every(event => eventoYaPasado(event, ahora))
  const visibles = sePuedenPlegar && !mostrarTerminados ? events.filter(event => event.all_day) : events

  const acciones = (
    <div className={`flex flex-wrap items-center justify-between gap-x-3 px-4 ${
      sePuedenPlegar ? (visibles.length > 0 ? 'border-b border-hairline' : '') : 'mt-auto border-t border-hairline lg:py-2.5'
    }`}>
      {sePuedenPlegar && (
        <button
          type="button"
          className="flex min-h-11 items-center gap-1 rounded-lg text-left text-xs font-semibold text-primary-strong hover:underline"
          aria-expanded={mostrarTerminados}
          onClick={() => setMostrarTerminados(abierto => !abierto)}
        >
          {mostrarTerminados ? t.inicio.plegarPlanesTerminados : t.inicio.verPlanesTerminados(conHora.length)}
          <ChevronDown size={14} className={mostrarTerminados ? 'rotate-180' : ''} aria-hidden />
        </button>
      )}
      <SectionLink href="/calendar">{t.inicio.verCalendario}</SectionLink>
    </div>
  )

  return (
    <div className="flex flex-col">
      {/* El rótulo de la columna en escritorio, donde los planes comparten fila
          con las tareas y el menú. En móvil los planes abren la tarjeta justo
          debajo del saludo y no lo necesitan: se queda para quien escucha. */}
      <h2 className="px-4 py-2 text-xs font-bold text-muted max-lg:sr-only">{t.inicio.planesDeHoy}</h2>
      {sePuedenPlegar && acciones}
      <ul className="divide-y divide-hairline" hidden={visibles.length === 0}>
        {visibles.map(event => {
          const asignado = resolveAssignee(event, members, kids)
          const pasado = !!ahora && planYaPasado(event, ahora)
          const esProximo = event.id === proximo?.id
          return (
            <li key={event.id}>
              {/* La fila entera es el botón que abre el plan (04-09-2026): en
                  Inicio se veía lo de hoy y para cambiar la hora de una cita
                  había que ir al calendario y buscarla. Es el mismo gesto que
                  la fila de la agenda, y por eso abre el mismo formulario. */}
              {/* **En el móvil, una sola línea por plan** (24-12-2026): la hora a la izquierda, el
                  título en medio y el chip de quien lo tiene **a la derecha**, y no debajo del
                  título como antes (cada plan medía 77 px y ahora ~46). Es una rejilla de tres
                  columnas; desde `lg` vuelven a ser dos y el chip baja a la segunda fila, bajo
                  el título, como siempre. */}
              <button
                type="button"
                onClick={() => onOpen(event)}
                title={event.title}
                className={`grid min-h-11 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2 text-left transition-colors hover:bg-surface lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start lg:py-3 ${pasado ? 'opacity-55' : ''} ${esProximo ? 'bg-primary-tint' : ''}`}
              >
                {/* 48 px, lo mismo que el círculo de marcar de las tareas y el dibujo de las comidas de debajo: los
                    títulos de los tres bloques empiezan en la misma vertical (27-12-2026). */}
                <div className="flex w-12 items-center gap-1.5 lg:pt-0.5">
                  {/* Donde estaba el reloj, que no decía nada que no dijera ya la
                      hora: el punto de color de quien tiene el plan, amarillo si
                      es de toda la familia. Igual que en "Próximos días" y en la
                      agenda del calendario. */}
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: eventColor(event, members, kids) }}
                    aria-hidden
                  />
                  <span className={`text-xs font-bold leading-tight tabular-nums ${esProximo ? 'text-primary-strong' : 'text-muted'}`}>
                    {event.all_day ? t.inicio.todoElDia : formatTime(event.start_at)}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className={`text-ink leading-snug ${esProximo ? 'text-base font-bold' : 'text-sm font-semibold'}`}>
                    {esProximo && <span className="sr-only">{t.inicio.siguientePlan} </span>}
                    {event.title}
                  </p>
                  {/* Lo que en escritorio dice la línea de la cabecera de la tarjeta
                      (`ResumenDelDia`): aquí, en la fila del propio plan, que es de lo que habla.
                      «Ahora» si ya ha empezado, la cuenta atrás si no. */}
                  {esProximo && falta && (
                    <span data-siguiente className="block text-xs font-semibold text-primary-strong lg:hidden">
                      {falta.empezado ? t.inicio.siguiente.enCurso : `${t.inicio.siguiente.etiqueta} · ${t.inicio.siguiente.faltan(duracionCorta(falta.minutos))}`}
                    </span>
                  )}
                </div>
                {/* La etiqueta de toda la app: el color de la persona de
                    fondo y el nombre en tinta. Era la última que quedaba en
                    color macizo con el texto calculado encima (10-09-2026),
                    justo en la tarjeta que más se mira. */}
                {asignado && (
                  <span
                    className="etiqueta-persona inline-block max-w-[7rem] px-1.5 py-0.5 text-[11px] max-lg:truncate lg:col-start-2 lg:row-start-2 lg:mt-1 lg:justify-self-start"
                    style={{ backgroundColor: fondoDePersona(asignado.color) }}
                  >
                    {asignado.name}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
      {!sePuedenPlegar && acciones}
    </div>
  )
})
