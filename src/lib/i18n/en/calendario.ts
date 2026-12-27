import type { calendario as es } from '../es/calendario'

export const calendario: typeof es = {
  vistas: {
    agenda: 'Agenda',
    dia: 'Day',
    semana: 'Week',
    mes: 'Month',
  },

  formatos: {
    dia: 'EEEE d MMMM',
    diaYMes: 'd MMMM',
    diaYMesCorto: 'd MMM',
    celda: 'EEEE d MMMM',
    resultado: 'EEEE d MMMM yyyy',
    mesLargo: 'MMMM yyyy',
    mesCorto: 'MMM yyyy',
    diaLargo: 'EEEE, d MMMM',
    diaCorto: 'EEE, d MMM',
    diaYNumero: 'EEEE d',
    semanaDesdeOtroMes: 'd MMM',
    semanaDesdeOtroMesCorto: 'd MMM',
    semanaHasta: 'd MMMM',
    semanaHastaCorto: 'd MMM',
  },

  iniciales: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],

  semana: {
    plurales: ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'],
    y: 'and',
  },

  tramos: {
    hoy: 'Today',
    manana: 'Tomorrow',
    estaSemana: 'This week',
    laSemanaQueViene: 'Next week',
    mes: 'MMMM',
    mesYAno: 'MMMM yyyy',
  },

  cabecera: {
    queEnsena: 'What the calendar shows',
    anterior: { mes: 'Previous month', semana: 'Previous week', dia: 'Previous day' },
    siguiente: { mes: 'Next month', semana: 'Next week', dia: 'Next day' },
    hoy: 'Today',
  },

  apuntarAlgo: 'Add something',
  apuntarAlgoALas: (fecha: string, hora: string) => `Add something on ${fecha} at ${hora}`,
  todoElDia: 'All day',
  tiraDeLaSemana: {
    etiqueta: 'Go to a day of the week',
    aLaVista: (dia: string) => `${dia}, in view`,
  },
  elegirDia: (dia: string) => `Choose ${dia}`,
  festivo: 'Bank holiday',
  tareas: (n: number) => (n === 1 ? '1 task' : `${n} tasks`),
  ausencia: {
    vacaciones: (nombre: string) => `${nombre} · on holiday`,
    descanso: (nombre: string) => `${nombre} · day off`,
  },

  mes: {
    eligeUnDia: 'Pick a day to see what’s on.',
    verTodoLoQueViene: 'See everything coming up',
  },

  celda: {
    aLas: (titulo: string, hora: string) => `${titulo}, at ${hora}`,
    mas: (n: number) => `+${n} more`,
  },

  resumen: {
    planes: (n: number) => (n === 1 ? '1 plan' : `${n} plans`),
    familiaDeVacaciones: 'the family on holiday',
    familiaDescansando: 'the family on a day off',
    deVacaciones: (n: number, mas: boolean) => `${n}${mas ? ' more' : ''} on holiday`,
    descansando: (n: number, mas: boolean) => `${n}${mas ? ' more' : ''} on a day off`,
    sinPlanes: 'no plans',
  },

  panelDelDia: {
    queHay: (fecha: string) => `What’s on ${fecha}`,
    nadaApuntado: 'Nothing planned.',
    hoy: 'Today',
    manana: 'Tomorrow',
  },

  agenda: {
    nombre: 'Agenda',
    porPersona: 'Agenda by person',
    buscar: 'Search…',
    buscarEnElCalendario: 'Search the calendar',
    ejes: { dia: 'By day', persona: 'By person' },
    resultados: (n: number) => (n === 1 ? '1 result in the whole calendar' : `${n} results in the whole calendar`),
    sinCoincidencias: 'No matches',
    ningunEventoCon: (busqueda: string) => `No plans or tasks with “${busqueda}”`,
    tipoPlan: 'Plan',
    tipoTarea: 'Task',
    sinPlanes: 'No plans',
  },

  verTareasDelDia: (n: number, dia: string) => (n === 1 ? `See the task on ${dia}` : `See the ${n} tasks on ${dia}`),

  tareasDelDia: {
    atrasada: 'Overdue',
    todasAtrasadas: (n: number) => (n === 1 ? '1 overdue task' : `${n} overdue tasks`),
    atrasadas: (n: number) => `${n} overdue`,
    ocultar: 'Hide the tasks',
  },

  ausencias: {
    titulo: 'Holidays and days off',
    vacaciones: {
      hoy: 'on holiday today',
      manana: 'on holiday tomorrow',
      el: (fecha: string) => `on holiday on ${fecha}`,
      hasta: (fecha: string) => `on holiday until ${fecha}`,
      del: (desde: string, hasta: string) => `on holiday from ${desde} to ${hasta}`,
    },
    descanso: {
      hoy: 'off today',
      manana: 'off tomorrow',
      el: (fecha: string) => `off on ${fecha}`,
      hasta: (fecha: string) => `off until ${fecha}`,
      del: (desde: string, hasta: string) => `off from ${desde} to ${hasta}`,
    },
    editar: (titulo: string, nombre: string, estado: string) => `Edit ${titulo}: ${nombre} ${estado}`,
  },

  cumples: {
    titulo: 'Birthdays',
    hoy: 'today',
    manana: 'tomorrow',
    el: (fecha: string) => `on ${fecha}`,
    cuandoYEdad: (cuando: string, edad: string | null) => (edad ? `${cuando}, ${edad}` : cuando),
    editar: (nombre: string, detalle: string) => `Edit ${nombre}’s birthday: ${detalle}`,
    yaPasaron: (n: number) => `${n} already passed`,
  },

  evento: {
    editar: 'Edit entry',
    apuntarCumple: 'Add a birthday',
    apuntarEnElCalendario: 'Add to the calendar',
    eliminar: 'Delete',
    confirmar: 'Confirm',
    queEs: 'What is it',
    tipos: {
      evento: 'A plan',
      vacaciones: 'Holiday',
      descanso: 'Day off',
      festivo: 'Bank holiday',
      cumple: 'Birthday',
      tarea: 'A task',
    },
    paraElDia: (dia: string) => `Goes on ${dia}`,
    formatoParaElDia: 'EEEE d MMMM',
    cambiarDia: 'Change the day',
    sinAvisoExplica: 'Tap the bell to remind anyone with reminders turned on in Settings.',
    deQuien: 'Whose',
    tituloOpcional: 'Title (optional)',
    titulo: 'Title',
    placeholders: {
      vacaciones: 'Holiday',
      descanso: 'Day off',
      festivo: 'Bank holiday',
      cumple: 'Grandma Carmen',
      evento: 'What’s happening?',
    },
    descripcion: 'Description (optional)',
    descripcionPlaceholder: 'Place, notes…',
    desde: 'From',
    hasta: 'To',
    dia: 'Day',
    anoDeNacimiento: 'Year of birth',
    fecha: 'Date',
    inicio: 'Start',
    fin: 'End',
    sinHoraEsTodoElDia: 'Leave the time blank to save this as an all-day event.',

    guardarCambios: 'Save changes',
    apuntarCumpleanos: 'Add birthday',
    apuntarDias: (n: number) => (n === 1 ? 'Add 1 day' : `Add ${n} days`),
    apuntarVacaciones: 'Add holiday',
    apuntarDescanso: 'Add day off',
    apuntarFestivo: 'Add bank holiday',
    apuntar: 'Add',

    avisar: 'Remind',
    sinAviso: 'No reminder',
    antelaciones: { 15: '15 minutes before', 30: '30 minutes before', 60: '1 hour before', 1440: '1 day before' },
    leLlega: 'Goes to anyone with reminders turned on in Settings.',

    errores: {
      algunDia: 'Pick at least one day',
      fechaDeFin: 'Give an end date',
      finAntesDelInicio: 'The end date must be after the start date',
      maximo52Semanas: 'The longest it can run is 52 weeks',
      ningunEvento: 'These settings won’t create any events',
      anoFinal: 'The last year must be the same as or after the first',
      ultimoDia: 'The last day can’t be before the first',
    },
  },

  borrarSerie: {
    seRepite: 'This event repeats',
    queEliminar: 'What do you want to delete?',
    soloEste: 'Delete just this one',
    todaLaSerie: 'Delete the whole series',
    cancelar: 'Cancel',
  },

  repeticion: {
    titulo: 'Repeat',
    opciones: { none: 'Doesn’t repeat', weekly: 'Every week', yearly: 'Every year' },
    repetirLosDias: 'Repeat on',
    terminaEl: 'Ends on',
    repetirHastaElAno: 'Repeat until the year',
    cada: 'Every',
    cadaSemana: 'Week',
    cadaDosSemanas: '2 weeks',
    opcional: '(optional)',
    semanal: (dias: string, fin: string, alternas: boolean, sinFin: boolean) =>
      `will be added on ${dias}${alternas ? ', every other week,' : ''} ${sinFin ? 'for the next 52 weeks, until' : 'until'} ${fin}.`,
    anual: (ano: number) => `will be added on the same day every year until ${ano}.`,
    seCrearan: (n: number) => (n === 1 ? '1 event will be created.' : `${n} events will be created.`),
    elEvento: 'The event',
    porSeparado: 'You can edit each event separately.',
  },

  tiempo: {
    estados: {
      despejado: 'Clear',
      pocasNubes: 'Mostly clear',
      nubesYClaros: 'Partly cloudy',
      cubierto: 'Overcast',
      niebla: 'Fog',
      llovizna: 'Drizzle',
      lluvia: 'Rain',
      nieve: 'Snow',
      chubascos: 'Showers',
      chubascosDeNieve: 'Snow showers',
      tormenta: 'Thunderstorm',
    },
    etiqueta: (estado: string, max: number, min: number, lluvia: number | null, cuando?: string | null) =>
      `${estado}, high ${max}°, low ${min}°${lluvia === null || lluvia === undefined ? '' : `, ${lluvia} % chance of rain`}${cuando ? `, rain ${cuando}` : ''}`,
    lluvia: (porcentaje: number) => `${porcentaje} % rain`,
    tramo: (desde: number, hasta: number) => `${desde}–${hasta} h`,
    // Sin el espacio: en inglés una hora de reloj de 24 h se escribe pegada a la `h` (`16–19h`), y es lo bastante corta
    // para la cabecera de cada día de la semana.
    tramoCorto: (desde: number, hasta: number) => `${desde}–${hasta}h`,
    dosTramos: (desde: number, hasta: number, desde2: number, hasta2: number) => `${desde}–${hasta} and ${desde2}–${hasta2} h`,
    dosTramosCortos: (desde: number, hasta: number, desde2: number, hasta2: number) => `${desde}–${hasta} · ${desde2}–${hasta2}h`,
    intermitente: 'on and off',
    lluviaIntermitente: 'Rain on and off',
    lluviaPosible: (cuando: string) => `Rain possible ${cuando}`,
    hasta: (maxima: number) => `up to ${maxima} %`,
    sinLluvia: 'no rain',
    lluviaSinDato: 'rain unknown',
    sinHorasAun: 'no hourly detail yet',
    deLaCiudad: (ciudad: string) => `The weather in ${ciudad}, the household's city`,
    seCambiaEnAjustes: 'Change it in Settings → Household',
    verDetalle: (ciudad: string) => `See today's weather in ${ciudad} in detail`,
    deLaHora: (hora: number, estado: string, temp: number, lluvia: number | null) =>
      `At ${hora}:00: ${estado}, ${temp}°${lluvia === null || lluvia === undefined ? '' : `, ${lluvia} % chance of rain`}`,
    porHoras: 'By the hour',
    tituloDeHoy: 'Today’s weather',
    tituloDelDia: (dia: string) => `Weather on ${dia}`,
    maxima: (grados: number) => `High ${grados}°`,
    minima: (grados: number) => `Low ${grados}°`,
    coincideConLaLluvia: (titulo: string, hora: string, cuando: string) => `${titulo}, at ${hora}, overlaps the rain (${cuando})`,
    verPorHoras: 'See it hour by hour',
    verTiempoDe: (dia: string) => `Choose ${dia} and see its weather`,
    posibleLluvia: 'Possible rain',
  },
}
