'use client'

import { usePathname } from 'next/navigation'
import { format } from 'date-fns'
import { useIsClient } from '@/hooks/useIsClient'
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
  const ahora = useIsClient() ? new Date() : null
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

  // El nombre de la pantalla va en verde de marca, no en tinta: la cabecera es
  // lo primero que se ve y es donde la app dice quién es. Se usa
  // `primary-strong` (#5C7A59) y no `primary` (#8BA888) por contraste: a 18 px
  // el título no llega a "texto grande", así que le toca el 4,5:1 de WCAG, y el
  // salvia claro se queda en 2,44 sobre el crema. El oscuro da 4,48 y sigue
  // siendo el mismo verde.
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
  // con su pestaña marcada. Por eso va **más tenue que un título**: tinta secundaria
  // (`muted`, 5:1 sobre el crema) y 16 px, no el verde de marca de los nombres. El nombre sigue en el encabezado para quien escucha.
  // Lo que **no** vuelve es el saludo: vive en la tarjeta del día, donde se lee grande
  // y cerca de lo que hay que hacer; en los dos sitios era decir la misma hora dos veces.

  return (
    // `lg:pl-56` deja libre el ancho de `SideNav`, que se pinta encima de esta
    // esquina. La columna estrecha de móvil (`max-w-lg`) se suelta en escritorio.
    <header className="fixed top-0 left-0 right-0 z-50 bg-canvas border-b border-line lg:pl-56">
      <div className="flex items-center h-14 max-w-lg mx-auto px-4 lg:max-w-none lg:px-8">
        {base === '/home' && title ? (
          // La fecha, **más tenue que un título**: en tinta secundaria y sin el verde de marca, que es
          // el de los nombres de pantalla. Es un dato que se mira de pasada, no un rótulo.
          <h1 className="text-base font-bold text-muted">
            <FechaDeHoy seccion={title} />
          </h1>
        ) : (
          <h1 className="font-extrabold tracking-tight text-primary-strong text-lg">{title ?? 'Farpi'}</h1>
        )}
        <div id={ID_ACCIONES_CABECERA} className="ml-auto flex items-center lg:hidden" />
      </div>
    </header>
  )
}
