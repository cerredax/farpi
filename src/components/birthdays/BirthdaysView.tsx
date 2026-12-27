'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Pencil } from 'lucide-react'
import { EventSheet } from '@/components/calendar/EventSheet'
import { EmptyState } from '@/components/ui/EmptyState'
import { ViewHeader } from '@/components/ui/ViewHeader'
import { agrupaCumplesPorMes, cumplesDeLaCasa, diaDeCumple } from '@/lib/birthdays'
import { DIAS_LISTA_CUMPLES, MINIMO_PARA_BUSCAR, ROUTES } from '@/lib/constants'
import { getLocalDateString } from '@/lib/date-utils'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { useStore } from '@/lib/store-context'
import { normalizaParaBuscar } from '@/lib/text'
import type { CumpleEnCasa } from '@/lib/birthdays'
import type { Event } from '@/types'

/**
 * Cumpleaños: los doce meses que vienen, mes a mes.
 *
 * Es la pantalla que faltaba para una pregunta que la app ya sabía contestar a
 * medias. Inicio avisa con dos semanas y el calendario enseña los del mes que
 * se está mirando, así que en septiembre no había dónde ver que la abuela
 * cumple en marzo. Aquí están todos y en orden, que es lo único que se le pide
 * a esta lista.
 *
 * **Repartidos por meses** desde el 13-09-2026: treinta y tantas filas iguales
 * y seguidas se leen como una cuerda y no como un año, y para saber si en marzo
 * hay algo había que ir bajando y mirando la columna de la izquierda renglón a
 * renglón. El reparto lo hace `agrupaCumplesPorMes`, que vive en `birthdays.ts`
 * porque es una cuenta de calendario y ahí es donde se prueban.
 *
 * **Y un buscador por nombre**, con el mismo umbral que el resto de la app: en
 * una lista que abarca un año entero, buscar a alguien es tan normal como
 * recorrerla. Solo mira el nombre —es lo único que hay— y sin tildes, como en
 * las listas. Buscando se siguen viendo los meses: lo que se quiere saber de un
 * nombre es justo cuándo cae.
 *
 * **Junta los dos orígenes** sin decir cuál es cuál: quien es de la casa sale
 * de su fecha de nacimiento en Ajustes y quien no, del cumpleaños apuntado en
 * el calendario. Lo hace `cumplesDeLaCasa`, y el porqué de que sean dos cosas
 * distintas está en `birthdays.ts`. Para quien mira la lista son lo mismo: un
 * nombre y un día.
 *
 * Por eso el `+` solo puede apuntar **a los de fuera**: a quien vive en casa no
 * se le apunta el cumpleaños, se le pone la fecha de nacimiento en su ficha.
 *
 * **Las filas se tocan**, y es ahí donde la costura de los dos orígenes asoma
 * una vez: llevan a donde se arregla cada cosa, que no es el mismo sitio. Un
 * cumpleaños apuntado abre aquí mismo el sheet del calendario —el nombre, el día
 * y el año de nacimiento— y el de quien es de la casa lleva a Ajustes, que es
 * donde vive la fecha de nacimiento de la que se deduce. Mandar los dos al mismo
 * formulario obligaría a dar de alta a la abuela como persona de la familia, que
 * es justo lo que se descartó en `birthdays.ts`.
 *
 * De una serie anual se edita **el cumpleaños de este año**, como en el
 * calendario: cada año es su propia fila. Borrar sí pregunta por la serie
 * entera (`EventSeriesDelete`).
 */
export function BirthdaysView() {
  const t = useT().cumpleanos
  const locale = localeDeFechas(useIdioma())
  const { kids, members, allEvents, createEvent, createYearlySeries, updateEvent, deleteEvent, deleteEventSeries } = useStore()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editando, setEditando] = useState<Event | null>(null)
  const [busqueda, setBusqueda] = useState('')

  const hoy = getLocalDateString()

  const cumples = useMemo(
    () => cumplesDeLaCasa(kids, allEvents, hoy, DIAS_LISTA_CUMPLES),
    [kids, allEvents, hoy],
  )

  const puedeBuscar = cumples.length >= MINIMO_PARA_BUSCAR
  const termino = normalizaParaBuscar(busqueda.trim())
  const buscando = puedeBuscar && termino.length > 0

  const meses = useMemo(() => {
    const visibles = buscando
      ? cumples.filter(cumple => normalizaParaBuscar(cumple.nombre).includes(termino))
      : cumples
    return agrupaCumplesPorMes(visibles, hoy, locale)
  }, [cumples, buscando, termino, hoy, locale])

  function abrirAlta() {
    setEditando(null)
    setSheetOpen(true)
  }

  function abrirEdicion(id: string) {
    const evento = allEvents.find(e => e.id === id)
    if (!evento) return
    setEditando(evento)
    setSheetOpen(true)
  }

  /**
   * Una fila. Lo que se ve es igual en los dos casos —cuándo, quién y qué edad—
   * porque de dónde sale el dato no es asunto de quien lo mira. Lo único que
   * cambia es a dónde lleva.
   */
  function fila({ id, nombre, fecha, dias, edad, apuntado }: CumpleEnCasa) {
    const contenido = (
      <>
        {/**
          * **El nombre en tinta y nada delante** (14-09-2026, segunda vuelta del
          * mismo día).
          *
          * Por la mañana iba dentro de una pastilla de color, como en Inicio y en
          * la agenda, y no funcionaba: allí la pastilla nombra a quien lleva un
          * plan entre otras cosas que no son personas, y esta pantalla es una
          * columna en la que **todas** las filas son un nombre. Treinta pastillas
          * seguidas se leen como una lista de etiquetas mal alineadas y no como
          * una lista de gente.
          *
          * El arreglo fue mover el color a un punto de 8 px delante, y el punto
          * se va ahora por lo mismo que se fue la pastilla, solo que visto ya en
          * la lista entera: **casi todos salen iguales**. En doce meses de
          * cumpleaños, los de la casa son cuatro o cinco y el resto son de fuera
          * —la abuela, el amigo del cole—, que no tienen color y llevaban el
          * punto en gris. Una columna de treinta puntos grises con cuatro de
          * color no dice de quién es cada fila: dice que hay una decoración.
          *
          * El color de una persona sigue estando donde sirve, que es donde hay
          * que distinguirla de otras cosas: los planes de Inicio y la agenda del
          * calendario. Aquí lo que se viene a leer es un nombre y un día.
          *
          * **El nombre arriba y entero, y el día y la edad debajo** (27-12-2026). En
          * una fila, la fecha (80 px) y la edad le dejaban al nombre unos 150 px a
          * 390, y «Cumpleaños de la abuela Marisa» se quedaba en «Cumpleaños de la…»:
          * se cortaba justo lo que se venía a leer. Ahora puede ocupar dos líneas.
          */}
        <span className="min-w-0 flex-1">
          <span translate="no" className="block text-sm font-semibold leading-snug text-ink wrap-anywhere">{nombre}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs font-semibold text-muted">
            {/* Hoy, en el salmón de «hoy» de toda la app; el resto, en gris de dato. */}
            <span className={dias === 0 ? 'rounded-full bg-hoy px-1.5 text-hoy-strong' : ''}>
              {diaDeCumple(fecha, dias, t, locale)}
            </span>
            {edad !== null && (
              <>
                <span aria-hidden>·</span>
                <span>{t.cumpleEdad(edad)}</span>
              </>
            )}
          </span>
        </span>
      </>
    )

    // `min-h-11` son los 44 px del criterio de la casa; con dos líneas la fila ya
    // pasa de ahí, y el suelo queda para un nombre corto sin edad.
    const clase = 'flex min-h-11 w-full items-center gap-2 px-4 py-2.5 text-left transition-colors hover:bg-surface'

    return (
      <li key={id}>
        {apuntado ? (
          <button
            type="button"
            onClick={() => abrirEdicion(id)}
            aria-label={t.editarElDe(nombre)}
            className={clase}
          >
            {contenido}
            <span aria-hidden className="inline-flex flex-shrink-0 items-center gap-1 text-xs font-semibold text-primary-strong">
              <Pencil size={13} strokeWidth={2.4} />
              {t.accionEditar}
            </span>
          </button>
        ) : (
          /* Enlace de verdad y no un botón: lleva a otra pantalla, así que se
             puede abrir en otra pestaña y el navegador dice a dónde va. Con
             `?seccion=familia` porque en móvil `/settings` a secas es el índice
             de las cinco secciones, y la fecha de nacimiento está en Familia. */
          <Link
            href={`${ROUTES.settings}?seccion=familia`}
            aria-label={t.cambiarFechaDe(nombre)}
            className={clase}
          >
            {contenido}
            <span aria-hidden className="inline-flex flex-shrink-0 items-center gap-0.5 text-xs font-semibold text-muted">
              {t.accionEnSuFicha}
              <ChevronRight size={14} strokeWidth={2.4} />
            </span>
          </Link>
        )}
      </li>
    )
  }

  // Lo mismo que hace el calendario: cambiar la clave remonta el sheet, y así el
  // formulario no arrastra lo que hubiera dentro de la fila anterior.
  const sheetKey = editando ? `edit-${editando.id}` : 'create'

  return (
    // El sheet, fuera del `space-y-*`: el margen entre hermanos entra en la
    // cuenta del `bottom` de una caja fija y lo deja asomando sobre la barra.
    <>
      {/* `lg:max-w-3xl` y no el ancho de Notas o Documentos: esto es una columna
          de filas de una línea, y estirada a 1152 px el nombre se queda pegado a
          la izquierda y la edad a un palmo, al otro lado de la pantalla. Es el
          mismo ancho que usa el detalle de una lista, que es la misma forma. */}
      <div className="max-w-lg mx-auto px-4 pt-5 pb-6 space-y-6 lg:max-w-3xl lg:px-6 lg:pt-6 lg:space-y-5">
        <ViewHeader
          buscador={puedeBuscar ? {
            value: busqueda,
            onChange: setBusqueda,
            placeholder: t.buscarEn(cumples.length),
            ariaLabel: t.buscarPorNombre,
          } : null}
          onAdd={abrirAlta}
          addLabel={t.apuntar}
        />

        {cumples.length === 0 ? (
          <EmptyState emoji="🎂" title={t.sinCumpleanos} />
        ) : meses.length === 0 ? (
          <EmptyState
            emoji="🔍"
            title={t.sinCoincidencias}
            description={t.nadieCon(busqueda.trim())}
          />
        ) : (
          meses.map(mes => (
            <section key={mes.clave} className="space-y-2">
              {/* El mismo rótulo que los tramos de la agenda: en versalitas y
                  apagado, porque separa y no compite con los nombres. */}
              <h2 className="px-1 text-xs font-bold uppercase tracking-widest text-muted">{mes.titulo}</h2>
              <ul className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm divide-y divide-hairline">
                {mes.cumples.map(fila)}
              </ul>
            </section>
          ))
        )}
      </div>

      {/* El mismo sheet del calendario, con el tipo ya puesto: apuntar un
          cumpleaños es apuntar un evento anual, y tener aquí un formulario
          propio sería la segunda forma de crear lo mismo. Y por eso mismo edita
          con él. `onDeleteSeries` va porque un cumpleaños apuntado **es** una
          serie anual: sin él, "Eliminar" solo ofrecería borrar el de este año y
          el que viene seguiría en la lista. */}
      <EventSheet
        key={sheetKey}
        open={sheetOpen}
        mode={editando ? 'edit' : 'create'}
        initial={editando}
        defaultKind="cumple"
        kids={kids}
        members={members}
        onClose={() => setSheetOpen(false)}
        onCreate={createEvent}
        onCreateYearlySeries={createYearlySeries}
        onUpdate={updateEvent}
        onDelete={deleteEvent}
        onDeleteSeries={deleteEventSeries}
      />
    </>
  )
}
