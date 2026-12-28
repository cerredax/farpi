import { NextResponse, type NextRequest } from 'next/server'
import { createAdminClient, FALTA_SERVICE_ROLE, respuestaSinServiceRole } from '@/lib/supabase/admin'
import { requiereSesion } from '@/lib/supabase/guard'
import {
  accionAlBorrarCuenta, confirmacionDeBorradoValida, ordenarFamiliasDelBorrado,
  type ContenidoDeFamilia, type FamiliaAlBorrarCuenta, type MiembroParaBorrar, type VistaPreviaDelBorrado,
} from '@/lib/borrado-cuenta'
import { FALTA_CONFIG_DRIVE, leerConexion, revocarEnGoogle } from '@/lib/document-storage/tokens'

export const runtime = 'nodejs'

/**
 * El motivo va al log del servidor y no a la respuesta, como en `/api/push` y
 * `/api/invite`: el mensaje de Postgres o del Admin API no le dice nada a quien
 * borra su cuenta y sí a quien sondea. Las excepciones son las reglas de negocio
 * —el último administrador, la confirmación— que hay que poder leer, y van con un
 * `codigo` para que la tarjeta las diga en su idioma.
 */
function fallo(contexto: string, mensaje: string, codigo = 'no-se-borro') {
  console.error(`[account/delete] ${contexto}:`, mensaje)
  return NextResponse.json({ error: 'No se pudo borrar la cuenta', codigo }, { status: 500 })
}

/** Lo que hay que escribir para confirmar: el correo, o el id si la cuenta no tiene. */
function cuentaDe(user: { id: string; email?: string | null }): string {
  return user.email || user.id
}

/**
 * La vista previa: qué va a pasar con cada familia antes de pulsar nada.
 *
 * Va con el cliente **del usuario** y no con el de servicio: todo lo que cuenta
 * está en familias suyas, la RLS ya le deja leerlo, y para enseñar no hace falta
 * más permiso que el de mirar. Quien decide de verdad es la RPC del POST, con
 * cerrojo: esto puede quedarse viejo un segundo después, y por eso el POST no se
 * fía de lo que se enseñó.
 */
export async function GET(req: NextRequest) {
  const guardia = await requiereSesion(req)
  if (guardia.fallo) return guardia.fallo
  const { supabase, user } = guardia

  const { data: mias, error: miasError } = await supabase
    .from('family_members').select('family_id').eq('user_id', user.id)
  if (miasError) return fallo('vista previa: pertenencias', miasError.message)
  const ids = [...new Set((mias ?? []).map(m => m.family_id as string))]

  const [familiasRes, miembrosRes, documentosRes] = await Promise.all([
    ids.length ? supabase.from('families').select('id, name').in('id', ids) : Promise.resolve({ data: [], error: null }),
    ids.length ? supabase.from('family_members').select('family_id, user_id, role').in('family_id', ids) : Promise.resolve({ data: [], error: null }),
    supabase.from('documents').select('id', { count: 'exact', head: true }).eq('storage_owner', user.id),
  ])
  const errorDeLectura = familiasRes.error ?? miembrosRes.error ?? documentosRes.error
  if (errorDeLectura) return fallo('vista previa: familias', errorDeLectura.message)

  const miembros = (miembrosRes.data ?? []) as (MiembroParaBorrar & { family_id: string })[]

  async function contenidoDe(familyId: string): Promise<ContenidoDeFamilia> {
    const contar = (tabla: string) =>
      supabase.from(tabla).select('id', { count: 'exact', head: true }).eq('family_id', familyId)
    const [hijos, eventos, tareas, listas, comidas, documentos] = await Promise.all(
      ['children', 'events', 'tasks', 'lists', 'meal_plans', 'documents'].map(contar),
    )
    const error = [hijos, eventos, tareas, listas, comidas, documentos].find(r => r.error)?.error
    if (error) throw new Error(error.message)
    return {
      personas: miembros.filter(m => m.family_id === familyId).length + (hijos.count ?? 0),
      eventos: eventos.count ?? 0,
      tareas: tareas.count ?? 0,
      listas: listas.count ?? 0,
      comidas: comidas.count ?? 0,
      documentos: documentos.count ?? 0,
    }
  }

  try {
    const familias: FamiliaAlBorrarCuenta[] = await Promise.all((familiasRes.data ?? []).map(async f => {
      const deEsta = miembros.filter(m => m.family_id === f.id)
      const accion = accionAlBorrarCuenta(user.id, deEsta)
      return {
        id: f.id as string,
        nombre: f.name as string,
        accion,
        otrasPersonas: deEsta.filter(m => m.user_id !== user.id).length,
        contenido: accion === 'borrar' ? await contenidoDe(f.id as string) : null,
      }
    }))
    const vista: VistaPreviaDelBorrado = {
      cuenta: cuentaDe(user),
      familias: ordenarFamiliasDelBorrado(familias),
      documentosEnTuDrive: documentosRes.count ?? 0,
      bloqueada: familias.some(f => f.accion === 'bloqueada'),
    }
    return NextResponse.json(vista)
  } catch (error) {
    return fallo('vista previa: contenido', error instanceof Error ? error.message : String(error))
  }
}

/**
 * Borrar la cuenta. Dos pasos, y el orden importa:
 *
 * 1. `delete_account_families`, una RPC que lo hace todo en las familias **en una
 *    transacción y con cerrojo**: comprueba el último admin de todas, borra
 *    aquellas en las que estás sola y te saca de las compartidas. O todo o nada.
 * 2. La cuenta de `auth.users`, con la API de admin.
 *
 * Si falla el 2, ya no estás en ninguna familia y la cuenta sigue: se dice tal
 * cual (`codigo: 'cuenta-pendiente'`) y reintentar es seguro, porque la RPC no
 * encuentra nada que hacer y solo queda borrar la cuenta. Ningún reintento se
 * lleva más de lo que se enseñó.
 *
 * Los archivos de los documentos **no se tocan**: viven en el Google Drive de
 * quien los subió, y entrar a borrar ahí sería usar un permiso que se dio para
 * guardar papeles de la familia para vaciarle el Drive. Lo que se va es la ficha,
 * con la familia. La conexión (`storage_connections`) sí se va, en cascada al
 * borrar el usuario.
 */
export async function POST(req: NextRequest) {
  const guardia = await requiereSesion(req)
  if (guardia.fallo) return guardia.fallo
  const { user } = guardia

  // La confirmación se comprueba aquí y no solo en la tarjeta: es lo que hace que
  // una llamada suelta —un botón que se dispara dos veces, un script, una
  // extensión— no borre una cuenta sin que nadie haya leído cuál.
  const { confirmacion } = await req.json().catch(() => ({})) as { confirmacion?: unknown }
  if (!confirmacionDeBorradoValida(confirmacion, cuentaDe(user))) {
    return NextResponse.json(
      { error: 'Escribe el correo de la cuenta para confirmar el borrado.', codigo: 'sin-confirmar' },
      { status: 400 },
    )
  }

  if (FALTA_SERVICE_ROLE) return respuestaSinServiceRole('account/delete')
  const admin = createAdminClient()

  const { data: resultado, error: rpcError } = await admin.rpc('delete_account_families', { p_user_id: user.id })
  if (rpcError) return fallo('borrado de las familias', rpcError.message)

  const familias = resultado as { ok: boolean; bloqueadas?: string[] } | null
  if (!familias?.ok) {
    return NextResponse.json(
      {
        error: 'Antes de borrar tu cuenta, nombra administrador a otra persona de la familia.',
        codigo: 'ultimo-admin',
        bloqueadas: familias?.bloqueadas ?? [],
      },
      { status: 409 },
    )
  }

  // El permiso de Drive, también del lado de Google (28-12-2026), como al pulsar «Desconectar». La fila de
  // `storage_connections` se va sola con la cuenta (`on delete cascade`), pero el permiso seguiría vivo en Google
  // hasta que alguien lo quitara a mano. Si falla, se sigue: lo que se ha pedido es borrar la cuenta, y Farpi ya no
  // guarda con qué usarlo.
  if (!FALTA_CONFIG_DRIVE) {
    try {
      const conexion = await leerConexion(user.id)
      if (conexion) await revocarEnGoogle(conexion.refreshToken)
    } catch (err) {
      console.warn('[account/delete] no se pudo revocar el permiso de Drive:', err instanceof Error ? err.message : err)
    }
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id)
  if (deleteError) return fallo('borrado del usuario', deleteError.message, 'cuenta-pendiente')

  return NextResponse.json({ ok: true })
}
