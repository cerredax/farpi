import type { comun as es } from '../es/comun'

export const comun: typeof es = {
  familia: 'Family',
  asignarA: 'Assign to',
  cerrar: 'Close',
  limpiarBusqueda: 'Clear search',
  marcarComoPendiente: 'Mark as not done',
  marcarComoCompletado: 'Mark as done',
  tarea: {
    marcar: (titulo: string) => `Mark "${titulo}" as done`,
    desmarcar: (titulo: string) => `Mark "${titulo}" as not done`,
    abrir: (titulo: string) => `Open the task "${titulo}"`,
  },
  apuntarQueHaceFalta: 'Mark as needed',
  beta: 'Beta',

  franjas: {
    breakfast: 'Breakfast',
    lunch: 'Lunch',
    // El comedor del colegio: lo que el niño come allí, no la comida de casa.
    school: 'School lunch',
    snack: 'Snack',
    dinner: 'Dinner',
  },

  categoriasDeDocumento: {
    salud: 'Health',
    colegio: 'School',
    personal: 'Personal',
    vivienda: 'Home',
    vehiculo: 'Vehicle',
    seguros: 'Insurance',
    finanzas: 'Finances',
    facturas: 'Bills',
    mascotas: 'Pets',
    viajes: 'Travel',
    otros: 'Other',
  },

  colores: {
    '#A8503A': 'Brick',
    '#7E5522': 'Leather',
    '#7A2E2E': 'Wine',
    '#4A6C8C': 'Blue',
    '#3D5C42': 'Forest green',
    '#8A3D4A': 'Garnet',
    '#536270': 'Slate',
    '#6B3F6D': 'Plum',
    '#F7B8CE': 'Bubblegum pink',
    '#FFAFA0': 'Light coral',
    '#F5D9A8': 'Golden champagne',
    '#F9BE94': 'Peach',
    '#F2A65A': 'Light pumpkin',
    '#D9A46C': 'Light cinnamon',
  },

  recurrencias: {
    none: 'Does not repeat',
    daily: 'Daily',
    weekly: 'Weekly',
    monthly: 'Monthly',
  },

  prioridades: {
    high: 'High',
    medium: 'Medium',
    low: 'Low',
  },

  prioridadAlta: 'High priority',

  estadosDePresupuesto: {
    pedido: { nombre: 'Requested', corto: 'Deciding' },
    aceptado: { nombre: 'Accepted', corto: 'Accepted' },
    descartado: { nombre: 'Turned down', corto: 'Turned down' },
  },

  store: {
    familiaNoEncontrada: 'Your family could not be found',
    errorCargando: 'The data could not be loaded',
    guardadoSinActualizar: 'Your change is saved. The screen could not refresh; it will retry automatically.',
    noSeGuardo: 'The change could not be saved',
    noSeCreoFamilia: 'The family could not be created',
    unicaFamilia: 'You cannot delete your only family.',
    noSeEliminoFamilia: 'The family could not be deleted',
    noSeCreoEvento: 'The event could not be created',
    noSeCreoSerie: 'The event series could not be created',
    noSeApuntaronMovimientos: 'The transactions could not be added',
    noSeGuardoDocumento: 'The document could not be saved',
    hecho: 'Done',
    alMarcar: {
      otraVezPendiente: 'Pending again',
      ultimaDeLaSerie: 'Done · That was the last one in the series',
      proximaVez: (cuando: string) => `Done today · Next time, ${cuando}`,
      manana: 'tomorrow',
      formatoProxima: 'd MMM',
    },
    tareaEliminada: 'Task deleted',
    eventoEliminado: 'Event deleted',
    comidaEliminada: 'Meal deleted',
    apunteEliminado: 'Entry deleted',
    pedidoEliminado: 'Quote deleted',
    comidaOcupada: 'That slot already has another meal: the previous one was not restored',
    notaEliminada: 'Note deleted',
    itemEliminado: 'Deleted',
    yaLoTeneis: (producto: string) => `“${producto}” is no longer needed`,
    vuelveAFaltar: (producto: string) => `“${producto}” is needed again`,
  },

  datos: {
    lecturaIncompleta: 'Some data could not be loaded. Please try again.',
    operacionFallida: 'The operation could not be completed',
    seleccionaUnArchivo: 'Choose a file to upload',
    noSeSubioADrive: 'The file could not be uploaded to Google Drive. Please try again.',
    driveNoConfirmo: 'Google Drive did not confirm the upload.',
    errorAlInvitar: 'The invitation could not be sent',
    noAutenticado: 'You are not signed in',
    demoSinArchivos: 'Demo mode does not store real files, so there is nothing to open.',
  },

  dictado: {
    dictar: 'Dictate with your voice',
    preparando: 'Opening the microphone… one moment',
    habla: 'Speak now · tap to finish',
    teOigo: 'I hear you · tap to finish',
    procesando: 'Processing what you said…',
    permiso: 'No permission to use the microphone. Turn it on in the browser settings for this site.',
    nada: "Didn't hear anything. Try again.",
    otro: "Couldn't dictate right now. Type it instead.",
  },
}
