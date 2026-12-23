import { NextResponse, type NextRequest } from 'next/server'
import { requiereSesion } from '@/lib/supabase/guard'
import { COOKIE_IDIOMA, idiomaDesdeCookie } from '@/lib/i18n/idiomas'
import { consultaDeCiudad } from '@/lib/tiempo'
import { buscarCiudades } from '@/lib/tiempo-openmeteo'

/**
 * Buscar una ciudad para ponerla en Ajustes: `/api/tiempo/ciudades?q=logroño`.
 *
 * Un texto demasiado corto no es un error sino «nada que buscar»: lista vacía y 200.
 * Los nombres vuelven en el idioma de la cookie del dispositivo (`farpi_idioma`),
 * que es el mismo que se ve en pantalla.
 */
export async function GET(req: NextRequest) {
  const guardia = await requiereSesion(req)
  if (guardia.fallo) return guardia.fallo

  const consulta = consultaDeCiudad(req.nextUrl.searchParams.get('q'))
  if (!consulta) return NextResponse.json({ ciudades: [] })

  const idioma = idiomaDesdeCookie(req.cookies.get(COOKIE_IDIOMA)?.value)
  try {
    const ciudades = await buscarCiudades(consulta, idioma)
    return NextResponse.json({ ciudades }, { headers: { 'Cache-Control': 'private, max-age=3600' } })
  } catch (err) {
    console.error('[tiempo] la búsqueda de ciudades falló:', err instanceof Error ? err.name : 'fallo')
    return NextResponse.json({ error: 'No se pudo buscar ahora mismo' }, { status: 502 })
  }
}
