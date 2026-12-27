/** Cumpleaños: la pantalla y los helpers de `lib/birthdays.ts` que también usan Inicio y el calendario. */
export const cumpleanos = {
  /** `edadEnPalabras`: «8 años», «1 año». */
  edad: (n: number) => (n === 1 ? '1 año' : `${n} años`),
  /** Lo que cumple, al final de la fila: «cumple 8 años». */
  cumpleEdad: (n: number) => (n === 1 ? 'cumple 1 año' : `cumple ${n} años`),

  /** `diaDeCumple`: cerca se dice en días y lejos con la fecha. */
  hoy: 'Hoy',
  manana: 'Mañana',
  formatoDia: 'EEE d MMM',

  buscarEn: (n: number) => `Buscar en ${n} cumpleaños…`,
  buscarPorNombre: 'Buscar un cumpleaños por nombre',
  apuntar: 'Apuntar un cumpleaños',
  sinCumpleanos: 'Sin cumpleaños',
  sinCoincidencias: 'Sin coincidencias',
  nadieCon: (busqueda: string) => `Nadie con «${busqueda}» en el nombre`,
  editarElDe: (nombre: string) => `Editar el cumpleaños de ${nombre}`,
  cambiarFechaDe: (nombre: string) => `Cambiar la fecha de nacimiento de ${nombre} en Ajustes`,
  /**
   * Lo que hace tocar la fila, escrito al final de ella (27-12-2026): un cumpleaños apuntado se edita aquí
   * mismo, y el de alguien de la casa se corrige en su ficha de Ajustes, de donde sale. Las dos filas eran
   * iguales y llevaban a sitios distintos sin avisar.
   */
  accionEditar: 'Editar',
  accionEnSuFicha: 'En su ficha',
}
