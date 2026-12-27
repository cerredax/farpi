import { createBrowserClient } from '@supabase/ssr'
import { IS_DEMO_MODE, SUPABASE_URL, SUPABASE_ANON_KEY } from './env'
import { darDeBajaEsteDispositivo } from '../push'
import { avisarOtrasPestanas, olvidarCuentaEnEsteNavegador } from '../sesion-local'

export { IS_DEMO_MODE }

export function createClient() {
  if (IS_DEMO_MODE) return null as never
  return createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY)
}

/**
 * Las páginas que el service worker guardó mientras había sesión.
 *
 * El worker hace network-first en las navegaciones y **se queda una copia** de lo
 * que salió bien, así que en el disco quedan `/home`, `/docs` y las demás tal y
 * como se vieron. Hoy eso no filtra ningún dato —las pantallas son cascarones de
 * cliente y los datos llegan después, del `StoreProvider`— pero es una invariante
 * que nadie escribió en ninguna parte: el día que una página del grupo `(app)`
 * renderice algo en el servidor, la caché de un móvil compartido lo enseñaría
 * después de cerrar sesión. Se vacía al salir y deja de ser un problema que hay
 * que recordar.
 *
 * Solo las páginas: lo estático y el precache viven en otra caché y se quedan,
 * que es lo que mantiene el fallback de sin conexión en pie (ver `public/sw.js`).
 *
 * No espera respuesta y no falla nunca: si el worker no está —primera visita,
 * navegador que no lo admite, iOS en una pestaña normal— salir tiene que
 * funcionar igual. Es limpieza, no una condición para cerrar la sesión.
 */
function vaciarPaginasCacheadas(): void {
  try {
    navigator.serviceWorker?.controller?.postMessage('farpi:vaciar-paginas')
  } catch {
    // Ni un log: `e2e/runtime.spec.ts` tumba la suite ante cualquier console.error,
    // y esto es lo más prescindible de todo el cierre de sesión.
  }
}

/**
 * Cerrar la sesión, y **lanzar si no se ha cerrado** (27-12-2026).
 *
 * Hasta esta fecha el error de `auth.signOut()` se ignoraba, y sin red es justo lo
 * que pasa: Supabase no consigue revocar la sesión y, a propósito, **no borra la
 * local**. La pantalla se iba a la portada como si hubiera salido y la sesión
 * seguía abierta en el dispositivo —el peor resultado en un móvil compartido—.
 * Ahora quien llama se entera y puede decirlo y reintentar (`useCerrarSesion`).
 *
 * `soloEsteDispositivo` es para después de borrar la cuenta: el usuario ya no
 * existe y no hay sesión que revocar en el servidor, solo la de aquí que olvidar.
 */
export async function signOut({ soloEsteDispositivo = false } = {}): Promise<void> {
  if (IS_DEMO_MODE) return
  // Antes de cerrar la sesión, porque la ruta que lo borra la pide.
  await darDeBajaEsteDispositivo()
  const supabase = createClient()
  const { error } = await supabase.auth.signOut(soloEsteDispositivo ? { scope: 'local' } : undefined)
  // Después de cerrar la sesión y no antes: si `signOut` falla, las páginas
  // cacheadas y lo demás siguen siendo de una sesión viva y tirarlos no arregla nada.
  if (error) throw error
  vaciarPaginasCacheadas()
  olvidarCuentaEnEsteNavegador()
  avisarOtrasPestanas({ tipo: 'sesion-cerrada' })
}
