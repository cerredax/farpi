/**
 * Lo que los textos legales y la aceptación tienen que decir igual en todas partes (28-12-2026).
 *
 * **`TERMS_VERSION` es la fecha en que se editaron los Términos de servicio** y es lo que queda apuntado en
 * `terms_acceptances` cuando alguien los acepta. Cambiarla hace que **todas** las cuentas tengan que volver a
 * aceptarlos al entrar (`PuertaDeTerminos`): se cambia solo con cambios relevantes, y a la vez que la fecha de
 * `/terminos`, que la lee de aquí. Una corrección de erratas no es una versión nueva.
 *
 * La de privacidad no se acepta —la política informa, no se consiente—, y por eso solo tiene fecha.
 */
export const TERMS_VERSION = '2026-12-28'
export const TERMS_FECHA = '28 de diciembre de 2026'
export const PRIVACIDAD_FECHA = '28 de diciembre de 2026'
export const BORRAR_CUENTA_FECHA = '28 de diciembre de 2026'

/** Para abrir una cuenta. Se informa antes del alta y se confirma con una casilla, sin pedir documentos. */
export const EDAD_MINIMA = 18

/** Quién gestiona Farpi y dónde se le escribe: el mismo correo para todo lo legal y lo de privacidad. */
export const TITULAR = 'Omar García Carballo'
export const CONTACTO_LEGAL = 'cerredax@gmail.com'

/** Si una cadena tiene la forma de una versión de los términos (la misma comprobación que la base). */
export function esVersionDeTerminos(texto: unknown): texto is string {
  return typeof texto === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(texto)
}
