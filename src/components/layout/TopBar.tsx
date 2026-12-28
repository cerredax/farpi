'use client'

import { usePathname } from 'next/navigation'
import { format } from 'date-fns'
import { useIsClient } from '@/hooks/useIsClient'
import { parseLocalDate } from '@/lib/date-utils'
import { useStore } from '@/lib/store-context'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { capitalize } from '@/lib/text'
import type { Diccionario } from '@/lib/i18n'

const titles: Record<string, keyof Diccionario['secciones']> = {
  '/home':      'inicio',
  '/calendar':  'calendario',
  '/tasks':     'tareas',
  '/lists':     'listas',
  '/meals':     'comidas',
  '/finances':  'finanzas',
  '/notes':     'notas',
  '/docs':      'documentos',
  '/birthdays': 'cumpleanos',
  '/settings':  'ajustes',
}

/**
 * La fecha de hoy, que es lo que pone la cabecera **en Inicio** donde las demás
 * pantallas ponen su nombre. El nombre queda para quien escucha (`sr-only`): el
 * encabezado dice «Inicio: Miércoles, 17 de junio» y a la vista, solo el día.
 *
 * Solo en el navegador: /home se prerenderiza, así que el HTML servido llevaría el día
 * del build. Hasta que hidrata la cabecera se queda sin texto visible (mide lo mismo,
 * es `h-14`) y no escribe otro título que luego cambie.
 */
function FechaDeHoy({ seccion }: { seccion: string }) {
  const t = useT()
  const locale = localeDeFechas(useIdioma())
  const { hoy } = useStore()
  const ahora = useIsClient() ? parseLocalDate(hoy) : null
  return (
    <>
      <span className="sr-only">{ahora ? `${seccion}: ` : seccion}</span>
      {ahora && capitalize(format(ahora, t.inicio.formatoFecha, { locale }))}
    </>
  )
}

/**
 * Dónde una pantalla puede colgar un control suyo en la cabecera, a la derecha del título y **solo en el
 * móvil** (24-12-2026). Lo usa el calendario para el selector de vista: en su propia fila le quitaba
 * ~90 px al título del mes, y la cabecera de arriba tenía todo ese lado vacío. La pantalla lo pinta con un
 * portal (`createPortal`) porque el estado del selector es suyo, no de la cabecera.
 */
export const ID_ACCIONES_CABECERA = 'acciones-cabecera'

export function TopBar() {
  const pathname = usePathname()
  const t = useT()
  const base = '/' + pathname.split('/')[1]
  const clave = titles[base]
  const title = clave ? t.secciones[clave] : undefined

  // **El nombre de la pantalla va en tinta, a 18 px y en extrabold** (27-12-2026, revisión visual): el verde
  // `primary-strong` se reserva para lo que se toca —acciones, enlaces y lo seleccionado—, y un título en verde
  // se leía como un enlace más. Fue verde de marca desde el principio («donde la app dice quién es»); lo
  // dice ahora el nombre de la columna de escritorio y la pestaña marcada de la barra de abajo.
  //
  // En Inicio la cabecera **dice "Inicio", como las demás dicen la suya**
  // (04-09-2026). Decía "Farpi", que era la única pantalla de la app donde la
  // barra de arriba hablaba de otra cosa que de dónde estás: el nombre de la app
  // ya lo dice la columna de escritorio, y en móvil no hace falta que lo diga
  // nada —quien abre la app sabe qué app ha abierto—. Lo que sí falta al llegar a
  // una pantalla es saber en cuál estás, y en Inicio era la única que no lo
  // decía. "Farpi" se queda como respaldo por si aparece una ruta sin nombre.
  //
  // **Desde el 23-12-2026 la cabecera de Inicio dice la fecha de hoy** («Miércoles, 17
  // de junio») y no «Inicio», por petición expresa: en un título es un dato sutil que
  // se lee sin ocupar sitio en la tarjeta, y dónde estás ya lo dice la barra de abajo,
  // con su pestaña marcada. **Desde el 27-12-2026 pesa lo mismo que el título de las demás** (18 px,
  // extrabold, tinta): fue «más tenue» (16 px en `muted`) y se quedaba como un rótulo de segunda en la única
  // pantalla donde la cabecera dice algo que cambia cada día. El nombre sigue en el encabezado para quien escucha.
  // Lo que **no** vuelve es el saludo: vive en la tarjeta del día, donde se lee grande
  // y cerca de lo que hay que hacer; en los dos sitios era decir la misma hora dos veces.

  return (
    // `lg:pl-56` deja libre el ancho de `SideNav`, que se pinta encima de esta
    // esquina. La columna estrecha de móvil (`max-w-lg`) se suelta en escritorio.
    <header className="fixed top-0 left-0 right-0 z-50 bg-canvas border-b border-line lg:pl-56">
      <div className="flex items-center h-14 max-w-lg mx-auto px-4 lg:max-w-none lg:px-8">
        {/* Un solo estilo de título para todas las pantallas; en Inicio, con la fecha de hoy dentro. */}
        <h1 className="text-lg font-extrabold tracking-tight text-ink">
          {base === '/home' && title ? <FechaDeHoy seccion={title} /> : title ?? 'Farpi'}
        </h1>
        <div id={ID_ACCIONES_CABECERA} className="ml-auto flex items-center lg:hidden" />
      </div>
    </header>
  )
}
