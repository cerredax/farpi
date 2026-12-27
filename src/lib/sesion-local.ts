/**
 * Lo que una cuenta deja en el navegador, y cómo se entera el resto de pestañas
 * de que la sesión se ha cerrado (27-12-2026).
 *
 * Cerrar sesión ya vaciaba las páginas cacheadas por el service worker, pero
 * quedaban tres cosas de la cuenta anterior en un dispositivo compartido:
 *
 * - **Claves del navegador** que son de la cuenta y no del dispositivo: la familia
 *   activa (un id de una familia ajena para quien entre después), el borrador de
 *   un documento a medio subir —nombre y descripción de un papel— y el día tocado
 *   en Inicio. Las que son del dispositivo (idioma, avisos apagados, la oferta de
 *   avisos descartada) se quedan: no dicen nada de nadie.
 * - **Las otras pestañas**, que seguían enseñando los datos de la familia, ya
 *   cargados en memoria, hasta que alguien las tocaba. Ahora reciben un mensaje
 *   por `BroadcastChannel` y se van a la portada recargando, que es lo único que
 *   tira de verdad lo que había en memoria.
 *
 * Nada de esto lanza: es limpieza, y salir tiene que funcionar aunque el
 * navegador no tenga `BroadcastChannel` o el almacenamiento esté bloqueado.
 */

import { CLAVE_BORRADOR_DOCUMENTO } from './borrador-documento'
import { ACTIVE_FAMILY_KEY } from './family-config'

/** El día tocado en «Esta semana» de Inicio (`HomeView`). En `sessionStorage`. */
export const CLAVE_DIA_TOCADO_EN_INICIO = 'farpi_inicio_dia_tocado'

/** Las claves que son de la cuenta y se van al salir. */
export const CLAVES_DE_LA_CUENTA = {
  local: [ACTIVE_FAMILY_KEY],
  sesion: [CLAVE_DIA_TOCADO_EN_INICIO, CLAVE_BORRADOR_DOCUMENTO],
} as const

interface Almacen { removeItem(clave: string): void }

/** Borra lo de la cuenta en este navegador. Recibe los almacenes para poder probarlo sin navegador. */
export function olvidarCuentaEnEsteNavegador(
  local: Almacen | undefined = typeof window === 'undefined' ? undefined : window.localStorage,
  sesion: Almacen | undefined = typeof window === 'undefined' ? undefined : window.sessionStorage,
): void {
  for (const [almacen, claves] of [[local, CLAVES_DE_LA_CUENTA.local], [sesion, CLAVES_DE_LA_CUENTA.sesion]] as const) {
    for (const clave of claves) {
      try {
        almacen?.removeItem(clave)
      } catch {
        // Un almacenamiento bloqueado no impide salir.
      }
    }
  }
}

export const CANAL_DE_SESION = 'farpi-sesion'
export type MensajeDeSesion = { tipo: 'sesion-cerrada' }

export function esMensajeDeSesion(dato: unknown): dato is MensajeDeSesion {
  return typeof dato === 'object' && dato !== null && (dato as { tipo?: unknown }).tipo === 'sesion-cerrada'
}

/**
 * Avisa a las demás pestañas de este origen. El mensaje llega también al
 * `AppShell` de la propia pestaña (es otro objeto del mismo canal), y da igual:
 * quien sale ya se va a la portada recargando.
 */
export function avisarOtrasPestanas(mensaje: MensajeDeSesion): void {
  try {
    const canal = new BroadcastChannel(CANAL_DE_SESION)
    canal.postMessage(mensaje)
    canal.close()
  } catch {
    // Sin BroadcastChannel, las otras pestañas se enteran al volver a ellas
    // (la comprobación de `AppShell` al recuperar el foco).
  }
}

/** Escucha el aviso de las otras pestañas. Devuelve con qué dejar de escuchar. */
export function escucharOtrasPestanas(alCerrarse: () => void): () => void {
  try {
    const canal = new BroadcastChannel(CANAL_DE_SESION)
    canal.onmessage = evento => {
      if (esMensajeDeSesion(evento.data)) alCerrarse()
    }
    return () => canal.close()
  } catch {
    return () => {}
  }
}
