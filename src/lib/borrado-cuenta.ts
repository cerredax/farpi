/**
 * Qué le pasa a cada familia cuando alguien borra su cuenta.
 *
 * Quien decide de verdad es la RPC `delete_account_families` (`supabase/schema.sql`),
 * que lo hace dentro de un cerrojo. Esto es su espejo para **enseñarlo antes**: la
 * vista previa de `/api/account/delete` lo usa para decir qué familia se borra
 * entera, de cuál sales y cuál lo impide. Si cambia una regla, cambian las dos.
 */

export type AccionAlBorrarCuenta =
  /** Estás sola en ella: se borra con todo lo que tiene dentro. */
  | 'borrar'
  /** Es compartida y queda alguien que la gestione: sales tú y lo demás se queda. */
  | 'salir'
  /** Es compartida y eres la única admin: el borrado no se hace hasta nombrar otra. */
  | 'bloqueada'

export interface MiembroParaBorrar {
  user_id: string
  role: 'admin' | 'member'
}

export function accionAlBorrarCuenta(userId: string, miembros: MiembroParaBorrar[]): AccionAlBorrarCuenta {
  const yo = miembros.find(m => m.user_id === userId)
  const otros = miembros.filter(m => m.user_id !== userId)
  if (otros.length === 0) return 'borrar'
  if (yo?.role === 'admin' && !otros.some(m => m.role === 'admin')) return 'bloqueada'
  return 'salir'
}

/** Lo que se pierde con una familia que se borra entera. Las claves son las de `selectFamilySummary`. */
export interface ContenidoDeFamilia {
  personas: number
  eventos: number
  tareas: number
  listas: number
  comidas: number
  documentos: number
}

export interface FamiliaAlBorrarCuenta {
  id: string
  nombre: string
  accion: AccionAlBorrarCuenta
  /** Cuántas personas con cuenta quedan dentro cuando sales. */
  otrasPersonas: number
  /** Solo en las que se borran: lo que se va con ellas. */
  contenido: ContenidoDeFamilia | null
}

export interface VistaPreviaDelBorrado {
  /** A qué cuenta se refiere todo esto: lo que hay que escribir para confirmar. */
  cuenta: string
  familias: FamiliaAlBorrarCuenta[]
  /** Fichas de documentos con archivo en tu Drive: los archivos se quedan allí. */
  documentosEnTuDrive: number
  /** `true` si alguna familia impide el borrado. */
  bloqueada: boolean
}

/** Orden de lectura: primero lo que impide, luego lo que se borra, y al final de dónde sales. */
const ORDEN: Record<AccionAlBorrarCuenta, number> = { bloqueada: 0, borrar: 1, salir: 2 }

export function ordenarFamiliasDelBorrado(familias: FamiliaAlBorrarCuenta[]): FamiliaAlBorrarCuenta[] {
  return [...familias].sort((a, b) => ORDEN[a.accion] - ORDEN[b.accion] || a.nombre.localeCompare(b.nombre, 'es'))
}

/**
 * La confirmación que la ruta exige: escribir la cuenta que se borra.
 *
 * No es una segunda contraseña ni demuestra quién eres —quien tiene la sesión
 * abierta sabe el correo—: demuestra que **la persona que pulsa ha leído a qué
 * cuenta afecta**. Se compara sin mayúsculas ni espacios de los lados, que es
 * como se escribe un correo a mano en un móvil.
 */
export function confirmacionDeBorradoValida(escrito: unknown, cuenta: string): boolean {
  if (typeof escrito !== 'string' || !cuenta) return false
  return escrito.trim().toLowerCase() === cuenta.trim().toLowerCase()
}
