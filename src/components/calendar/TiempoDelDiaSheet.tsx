'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { ChevronRight, Droplet, MapPin, Umbrella } from 'lucide-react'
import { format, isToday } from 'date-fns'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { extractTime, getLocalDateString } from '@/lib/date-utils'
import { ROUTES } from '@/lib/constants'
import { capitalize } from '@/lib/text'
import { planesConLluvia } from '@/lib/timeline'
import {
  cuandoLlueve,
  estadoDelTiempo,
  horasDeLaTira,
  LLUVIA_POR_HORAS,
  resumenDeLluvia,
  type TiempoDeLaHora,
  type TiempoDelDia,
} from '@/lib/tiempo'
import type { Event } from '@/types'

interface TiempoDelDiaSheetProps {
  open: boolean
  onClose: () => void
  /** El día del que se habla; `null` mientras está cerrado y no hay ninguno. */
  dia: Date | null
  tiempo: TiempoDelDia | undefined
  /** Sus horas, si se tienen (solo los cuatro primeros días de la previsión). */
  horas: TiempoDeLaHora[] | undefined
  /** Los planes, para decir cuáles con hora caen en un tramo de lluvia. */
  events: Event[]
  /** La ciudad de la casa, sin la región («Madrid»). Sin ella no se dice de dónde es ni dónde se cambia. */
  ciudad?: string
  /**
   * Qué hace «Ver por horas». Sin él es un enlace a `/calendar?dia=…&porHoras=1` (desde Inicio); con él, un
   * botón (desde el propio calendario, donde un enlace a la misma página no cambiaría la vista).
   */
  onVerPorHoras?: () => void
}

/**
 * **El tiempo de un día, en breve** (27-12-2026). Lo abre tocar el tiempo de Inicio, que antes bajaba hasta
 * «Esta semana» y elegía hoy en ella: movía la página y se llevaba el día que se tenía elegido (mañana, el
 * sábado). Ahora es un sheet que se abre encima y al cerrarse deja todo donde estaba.
 *
 * Dice lo que el resumen de Inicio no cabe a decir: **la ciudad** (es la de la casa, no la del móvil), la
 * **máxima y la mínima con su nombre**, la **lluvia** —con sus tramos si hay horas, y distinguiendo un 0 %, un
 * «sin dato» del proveedor y un día que aún no tiene horas— y **los planes con hora que caen en un tramo de
 * lluvia**. Eso último solo con las horas del día (`planesConLluvia`): la probabilidad del día no dice a qué
 * hora llueve. Desde aquí, el eje de ese día con el tiempo por horas y Ajustes → Casa para cambiar la ciudad.
 *
 * **Y el tiempo hora a hora, en una tira** (28-12-2026): de las 7 a las 21, cada hora con su dibujo, sus grados
 * y su lluvia (sin nada si es 0 %), y las de lluvia sobre fondo azul. La semana del móvil no tiene sitio para
 * decirlo en sus columnas, y tocar el tiempo de un día la abre aquí. Hoy arranca en la hora en curso.
 *
 * Sin entrada de historial (`historial={false}`), como `MoreMenu`: lo que lleva dentro son enlaces que navegan.
 */
export function TiempoDelDiaSheet({ open, onClose, dia, tiempo, horas, events, ciudad, onVerPorHoras }: TiempoDelDiaSheetProps) {
  const tt = useT()
  const t = tt.calendario.tiempo
  const locale = localeDeFechas(useIdioma())
  const info = tiempo ? estadoDelTiempo(tiempo.codigo) : null
  const fecha = dia ? getLocalDateString(dia) : null
  const esHoy = dia ? isToday(dia) : false
  const titulo = !dia || esHoy ? t.tituloDeHoy : t.tituloDelDia(format(dia, tt.calendario.formatos.diaYNumero, { locale }))

  const conHoras = (horas?.length ?? 0) > 0
  const resumen = resumenDeLluvia(horas)
  const coinciden = fecha && conHoras ? planesConLluvia(events, fecha, horas) : []

  // La lluvia con palabras, y sin confundir lo que no es lo mismo: «sin lluvia» (0 %), «lluvia sin dato»
  // (el proveedor no lo da) y un día lluvioso que aún no entra en las horas («sin detalle por horas aún»).
  let lluvia: string | null = null
  if (tiempo) {
    if (resumen) {
      lluvia = `${resumen.tipo === 'intermitente' ? t.lluviaIntermitente : t.lluviaPosible(cuandoLlueve(resumen, t)!)} · ${t.hasta(resumen.maxima)}`
    } else if (tiempo.lluvia === null) {
      lluvia = capitalize(t.lluviaSinDato)
    } else if (tiempo.lluvia === 0) {
      lluvia = capitalize(t.sinLluvia)
    } else {
      lluvia = capitalize(t.lluvia(tiempo.lluvia))
        + (!conHoras && tiempo.lluvia >= LLUVIA_POR_HORAS ? ` · ${t.sinHorasAun}` : '')
    }
  }
  const lluvioso = !!resumen || (tiempo?.lluvia ?? 0) >= LLUVIA_POR_HORAS

  const tira = horasDeLaTira(horas)
  const tiraRef = useRef<HTMLDivElement>(null)
  // Hoy, la tira arranca en la hora en curso: lo que ya ha pasado queda a la izquierda, a un gesto.
  useEffect(() => {
    const caja = tiraRef.current
    if (!open || !esHoy || !caja) return
    const ahora = caja.querySelector<HTMLElement>(`[data-hora-de-la-tira$="T${String(new Date().getHours()).padStart(2, '0')}"]`)
    caja.scrollLeft = ahora ? caja.scrollLeft + ahora.getBoundingClientRect().left - caja.getBoundingClientRect().left - 20 : 0
  }, [open, esHoy, fecha])

  return (
    <BottomSheet open={open} title={titulo} onClose={onClose} historial={false}>
      {tiempo && info && fecha ? (
        <div data-tiempo-del-dia={fecha} className="space-y-4 px-5 pb-6 pt-1">
          {ciudad && (
            <p data-ciudad-del-sheet className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-ink">
              <MapPin size={15} strokeWidth={2.4} aria-hidden className="flex-shrink-0 text-muted" />
              <span className="min-w-0 break-words">{ciudad}</span>
            </p>
          )}

          <div className="flex items-center gap-3">
            <span aria-hidden className="text-4xl leading-none">{info.emoji}</span>
            <div className="min-w-0">
              <p className="text-base font-bold text-ink">{t.estados[info.estado]}</p>
              <p data-temperaturas className="text-sm font-semibold text-ink">
                {t.maxima(tiempo.max)} · <span className="text-muted">{t.minima(tiempo.min)}</span>
              </p>
            </div>
          </div>

          {lluvia && (
            <p data-lluvia-del-sheet className={`flex items-start gap-1.5 text-sm font-semibold ${lluvioso ? 'text-lluvia-strong' : 'text-ink'}`}>
              <Droplet size={15} strokeWidth={0} aria-hidden className="mt-0.5 flex-shrink-0 fill-current" />
              <span>{lluvia}</span>
            </p>
          )}

          {/* La tira hora a hora: a sangre en el sheet (`-mx-5`) y desplazable a lo ancho. Cada hora es una imagen
              con su etiqueta para el lector, como las del eje de la vista Día; la tira se puede enfocar para moverla
              con el teclado. */}
          {tira.length > 0 && (
            <div
              ref={tiraRef}
              role="group"
              tabIndex={0}
              aria-label={t.horaAHora}
              data-tira-de-horas
              className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 focus-visible:outline-2 focus-visible:outline-primary-strong"
            >
              {tira.map(h => {
                const deLaHora = estadoDelTiempo(h.codigo)
                if (!deLaHora) return null
                const llueve = h.lluvia !== null && h.lluvia >= LLUVIA_POR_HORAS
                return (
                  <div
                    key={h.hora}
                    role="img"
                    aria-label={t.deLaHora(h.hora, t.estados[deLaHora.estado], h.temp, h.lluvia)}
                    data-hora-de-la-tira={`${h.fecha}T${String(h.hora).padStart(2, '0')}`}
                    className={`flex w-14 flex-shrink-0 flex-col items-center gap-1 rounded-xl py-2 ${llueve ? 'bg-lluvia' : 'bg-canvas'}`}
                  >
                    <span aria-hidden className="text-[11px] font-semibold text-muted tabular-nums">{t.horaCorta(h.hora)}</span>
                    <span aria-hidden className="text-lg leading-none">{deLaHora.emoji}</span>
                    <span aria-hidden className="text-sm font-bold text-ink tabular-nums">{h.temp}°</span>
                    {/* El 0 % no se dice, como en el eje; el hueco se guarda para que las horas midan lo mismo. */}
                    <span aria-hidden className={`flex h-3.5 items-center gap-0.5 text-[11px] tabular-nums ${llueve ? 'font-bold text-lluvia-strong' : 'font-semibold text-muted'}`}>
                      {h.lluvia !== null && h.lluvia > 0 && (
                        <>
                          <Droplet className="h-2.5 w-2.5 fill-current" strokeWidth={0} />
                          {`${h.lluvia} %`}
                        </>
                      )}
                    </span>
                  </div>
                )
              })}
            </div>
          )}

          {coinciden.length > 0 && (
            <ul className="space-y-1.5 rounded-xl bg-lluvia px-3 py-2.5">
              {coinciden.map(({ event, tramo }) => (
                <li key={event.id} data-plan-con-lluvia={event.id} className="flex items-start gap-1.5 text-sm text-ink">
                  <Umbrella size={15} strokeWidth={2.2} aria-hidden className="mt-0.5 flex-shrink-0 text-lluvia-strong" />
                  <span className="min-w-0 break-words">{t.coincideConLaLluvia(event.title, extractTime(event.start_at), t.tramo(tramo.desde, tramo.hasta))}</span>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-col border-t border-hairline pt-1">
            {conHoras && onVerPorHoras && (
              <button
                type="button"
                onClick={onVerPorHoras}
                data-ver-por-horas
                className="flex min-h-11 items-center justify-between gap-2 text-left text-sm font-semibold text-primary-strong hover:underline"
              >
                {t.verPorHoras}
                <ChevronRight size={16} aria-hidden />
              </button>
            )}
            {conHoras && !onVerPorHoras && (
              <Link
                href={`${ROUTES.calendar}?dia=${fecha}&porHoras=1`}
                onClick={onClose}
                data-ver-por-horas
                className="flex min-h-11 items-center justify-between gap-2 text-sm font-semibold text-primary-strong hover:underline"
              >
                {t.verPorHoras}
                <ChevronRight size={16} aria-hidden />
              </Link>
            )}
            {/* Solo desde `lg` (28-12-2026), como en el detalle del día: en el móvil sobraba. */}
            {ciudad && esHoy && (
              <Link
                href={`${ROUTES.settings}?seccion=casa`}
                onClick={onClose}
                data-ciudad-del-tiempo
                className="hidden min-h-11 items-center gap-1.5 text-xs text-muted hover:text-ink lg:flex"
              >
                <span>{t.deLaCiudad(ciudad)} · <span className="font-semibold text-primary-strong underline underline-offset-2">{t.seCambiaEnAjustes}</span></span>
              </Link>
            )}
          </div>
        </div>
      ) : null}
    </BottomSheet>
  )
}
