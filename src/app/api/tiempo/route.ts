import { NextResponse, type NextRequest } from 'next/server'
import { requiereSesion } from '@/lib/supabase/guard'
import { coordenadasDeLaPeticion } from '@/lib/tiempo'
import { previsionDe } from '@/lib/tiempo-openmeteo'

/**
 * La previsión de la ciudad de la familia: `/api/tiempo?lat=…&lon=…`.
 *
 * **Solo sirve la ciudad de una familia de quien pregunta.** Sin esa comprobación
 * esta ruta sería un servidor intermedio abierto a cualquier cuenta —el registro
 * está abierto—: con un bucle de coordenadas distintas se gastaría el cupo diario
 * de Open-Meteo del que depende el tiempo de todas las casas. Se comprueba **con el
 * cliente del usuario** y su RLS, antes de salir a ningún sitio, y deja el número
 * de entradas posibles en el de familias que hay.
 *
 * Si la columna `weather_lat` aún no existe en la base (el SQL de `schema.sql` sin
 * aplicar) la consulta falla y la ruta contesta 503: el calendario se queda sin
 * tiempo y sigue funcionando.
 *
 * La respuesta se puede guardar en el dispositivo un cuarto de hora (`private`:
 * nunca en una caché compartida, que se saltaría la sesión).
 */
export async function GET(req: NextRequest) {
  const guardia = await requiereSesion(req)
  if (guardia.fallo) return guardia.fallo
  const { supabase } = guardia

  const coordenadas = coordenadasDeLaPeticion(req.nextUrl.searchParams)
  if (!coordenadas) {
    return NextResponse.json({ error: 'Faltan las coordenadas: lat y lon' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('families')
    .select('id')
    .eq('weather_lat', coordenadas.lat)
    .eq('weather_lon', coordenadas.lon)
    .limit(1)
  if (error) {
    console.error('[tiempo] no se pudo comprobar la ciudad:', error.code ?? error.message)
    return NextResponse.json({ error: 'No se pudo comprobar la ciudad' }, { status: 503 })
  }
  if (!data || data.length === 0) {
    return NextResponse.json({ error: 'Esa no es la ciudad de tu familia' }, { status: 403 })
  }

  try {
    const { dias, horas } = await previsionDe(coordenadas.lat, coordenadas.lon)
    return NextResponse.json({ dias, horas }, { headers: { 'Cache-Control': 'private, max-age=900' } })
  } catch (err) {
    // El nombre y nada más: un mensaje de red puede llevar dentro el host.
    console.error('[tiempo] el proveedor no contesta:', err instanceof Error ? err.name : 'fallo')
    return NextResponse.json({ error: 'El tiempo no está disponible ahora mismo' }, { status: 502 })
  }
}
