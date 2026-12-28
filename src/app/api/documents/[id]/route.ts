import { NextResponse, type NextRequest } from 'next/server'
import { requiereSesion } from '@/lib/supabase/guard'
import { getProvider } from '@/lib/document-storage'
import { documentoVisible, origenDe, respuestaDeError } from '@/lib/document-storage/api'
import { contextoDeAlmacen, FALTA_CONFIG_DRIVE, respuestaSinConfigDrive } from '@/lib/document-storage/tokens'
import { ErrorAlmacen } from '@/lib/document-storage/types'

/**
 * Borrar un documento: **dos acciones y no una** (28-12-2026).
 *
 * - **Quitar de Farpi** (sin parámetros): la ficha y nada más. Puede hacerlo cualquier miembro, como dice la
 *   RLS, y no toca ningún Drive. Es lo mismo que un `delete` directo por PostgREST, que la RLS ya permitía.
 * - **Eliminar también de mi Google Drive** (`?archivo=1`): solo **quien lo subió**. Manda el archivo a la
 *   papelera de su Drive y, si sale bien —o si ya no estaba—, quita la ficha.
 *
 * Hasta entonces cualquier miembro, al borrar la ficha, borraba además el archivo del Drive de quien lo subió,
 * para siempre y sin papelera, con un permiso que ese dueño había prestado para **leer**. Y la ficha se iba
 * primero: si Drive fallaba, el archivo quedaba suelto en su disco sin ninguna referencia que lo dijera.
 *
 * El orden de la segunda acción es el contrario a propósito: **primero el archivo, después la ficha**. Si
 * Drive falla, la ficha se queda y la respuesta lo dice, así que se puede reintentar sin perder la referencia.
 * Si lo que falla es la ficha, el archivo ya está en la papelera y reintentar no hace daño: un archivo en la
 * papelera se lee como «ya no está» y se pasa directamente a la ficha.
 *
 * La restricción al dueño es del servidor, no de la interfaz: un tercero que llame con `?archivo=1` recibe un
 * 403 sin que se toque nada. Y antes de tocar el archivo se comprueba que su etiqueta sea la de la familia de
 * la ficha, como al leerlo (`/api/documents/[id]/file`).
 */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guardia = await requiereSesion(req)
  if (guardia.fallo) return guardia.fallo
  const { supabase, user } = guardia

  const { id } = await params
  const doc = await documentoVisible(supabase, id)
  if (!doc) return NextResponse.json({ error: 'Documento no encontrado' }, { status: 404 })

  const tambienArchivo = req.nextUrl.searchParams.get('archivo') === '1'
  if (tambienArchivo) {
    if (!doc.storage_owner || doc.storage_owner !== user.id) {
      return NextResponse.json(
        { error: 'Solo quien subió el documento puede borrarlo de su Google Drive.' },
        { status: 403 },
      )
    }
    if (FALTA_CONFIG_DRIVE) return respuestaSinConfigDrive('documents/[id]')

    try {
      const ctx = await contextoDeAlmacen({
        ownerId: doc.storage_owner,
        familyId: doc.family_id,
        origen: origenDe(req),
      })
      const proveedor = getProvider(doc.storage_provider)
      const archivo = await proveedor.describir(ctx, doc.storage_path)
      if (archivo.familia !== doc.family_id) {
        console.error('[documents/[id]] el archivo no es de la familia de la ficha:', doc.id)
        return NextResponse.json({ error: 'Documento no encontrado' }, { status: 404 })
      }
      await proveedor.borrar(ctx, doc.storage_path)
    } catch (err) {
      // Ya no estaba (o ya está en la papelera): no hay nada que borrar y se sigue con la ficha. Cualquier otro
      // fallo deja la ficha donde estaba y lo dice, que es lo que permite reintentar.
      if (!(err instanceof ErrorAlmacen && err.causa === 'archivo_no_esta')) {
        return respuestaDeError(err, 'documents/[id]', 'tu cuenta')
      }
    }
  }

  const { error } = await supabase.from('documents').delete().eq('id', id)
  if (error) {
    console.error('[documents/[id]] borrado de la ficha:', error.message)
    return NextResponse.json(
      {
        error: tambienArchivo
          ? 'El archivo ya está en la papelera de tu Google Drive, pero la ficha no se pudo quitar de Farpi. Inténtalo de nuevo.'
          : 'No se pudo quitar el documento de Farpi.',
      },
      { status: 500 },
    )
  }

  return NextResponse.json({ ok: true })
}
