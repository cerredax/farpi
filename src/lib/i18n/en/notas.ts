import type { notas as es } from '../es/notas'

export const notas: typeof es = {
  placeholderBuscar: 'Search…',
  buscar: 'Search notes',
  nuevaNota: 'New note',
  ningunaCoincide: 'No notes match',
  sinNotas: 'No notes',
  ningunaCoincideCon: (busqueda: string) => `Nothing matches “${busqueda}”`,

  fijada: 'Pinned',
  tarjeta: {
    copiar: 'Copy',
    copiada: 'Copied',
    noSePudoCopiar: 'Could not copy',
    editar: 'Edit',
    verEntera: 'Show all',
    verMenos: 'Show less',
    copiarLaNota: (titulo: string) => `Copy the note “${titulo}”`,
    editarLaNota: (titulo: string) => `Edit the note “${titulo}”`,
  },

  sheet: {
    nueva: 'New note',
    editar: 'Edit note',
    crear: 'Create note',
    guardar: 'Save',
    eliminar: 'Delete note',
    titulo: 'Title',
    tituloEjemplo: 'E.g. Home wifi',
    contenido: 'Content',
    opcional: '(optional)',
    copiarContenido: 'Copy content',
    copiado: 'Copied',
    noSePudoCopiar: 'Could not copy',
    contenidoEjemplo: 'Network: FARPI_2G\nPassword: …',
    fijar: 'Pin',
    arribaDelTodo: 'Keep at the top',
    icono: 'Icon',
  },
}
