/** Notas: la pantalla, la tarjeta y el sheet. */
export const notas = {
  /** El buscador va siempre (24-12-2026), también con una sola nota: no lleva la cuenta, como el de Listas. */
  placeholderBuscar: 'Buscar…',
  buscar: 'Buscar notas',
  nuevaNota: 'Nueva nota',
  ningunaCoincide: 'Ninguna nota coincide',
  sinNotas: 'Sin notas',
  ningunaCoincideCon: (busqueda: string) => `Ninguna coincide con «${busqueda}»`,

  /** La chincheta de la tarjeta, a oídas. */
  fijada: 'Fijada',
  /** Las acciones de la tarjeta (27-12-2026): copiar y leer entera sin abrir el formulario. */
  tarjeta: {
    copiar: 'Copiar',
    copiada: 'Copiada',
    noSePudoCopiar: 'No se pudo copiar',
    editar: 'Editar',
    verEntera: 'Ver entera',
    verMenos: 'Ver menos',
    copiarLaNota: (titulo: string) => `Copiar la nota «${titulo}»`,
    editarLaNota: (titulo: string) => `Editar la nota «${titulo}»`,
  },

  sheet: {
    nueva: 'Nueva nota',
    editar: 'Editar nota',
    crear: 'Crear nota',
    guardar: 'Guardar',
    eliminar: 'Eliminar nota',
    titulo: 'Título',
    tituloEjemplo: 'Ej: Wifi de casa',
    contenido: 'Contenido',
    opcional: '(opcional)',
    copiarContenido: 'Copiar contenido',
    copiado: 'Copiado',
    noSePudoCopiar: 'No se pudo copiar',
    contenidoEjemplo: 'Red: FARPI_2G\nClave: …',
    fijar: 'Fijar',
    arribaDelTodo: 'Arriba del todo',
    icono: 'Icono',
  },
}
