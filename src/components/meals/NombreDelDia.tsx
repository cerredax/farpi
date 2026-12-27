import { format } from 'date-fns'
import { capitalize } from '@/lib/text'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'

interface NombreDelDiaProps {
  day: Date
  esHoy: boolean
  /** `h3` en el listado de escritorio, donde cada día es una sección; `p` en la semana del móvil. */
  as?: 'p' | 'h3'
  /** Para colocarlo: relleno, borde, el fondo de hoy. */
  className?: string
}

/**
 * El nombre de un día en Comidas («Miércoles 24»), y «Hoy» detrás si lo es, en el salmón de hoy (`hoy-strong`).
 *
 * Lo comparten la semana del móvil (`WeekList`) y el listado de escritorio (`WeekMenuList`) desde el 27-12-2026: el
 * listado nació copiando la cabecera de la semana, y eran dos sitios para cambiar el formato o la marca de hoy.
 */
export function NombreDelDia({ day, esHoy, as: Etiqueta = 'p', className = '' }: NombreDelDiaProps) {
  const diccionario = useT()
  const locale = localeDeFechas(useIdioma())

  return (
    <Etiqueta className={`text-sm font-extrabold ${esHoy ? 'text-hoy-strong' : 'text-ink'} ${className}`}>
      {capitalize(format(day, diccionario.comidas.formatos.diaDeLista, { locale }))}
      {esHoy && <span className="ml-2 text-[11px] font-bold uppercase tracking-widest">{diccionario.comidas.semana.hoy}</span>}
    </Etiqueta>
  )
}
