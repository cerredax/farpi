/** El calendario: la cabecera, el mes, la agenda, el eje de horas, los bloques de debajo del mes y el sheet de un evento. */
export const calendario = {
  vistas: {
    agenda: 'Agenda',
    dia: 'Día',
    semana: 'Semana',
    mes: 'Mes',
  },

  /**
   * Los patrones de fecha de `date-fns`. El orden y las palabras de una fecha
   * también son del idioma, así que viajan con el resto de sus textos.
   */
  formatos: {
    /** "Martes 25 de agosto": el rótulo de un día en la agenda y en el panel del día. */
    dia: "EEEE d 'de' MMMM",
    /** "25 de agosto": dentro de una frase ("Qué hay el…"). */
    diaYMes: "d 'de' MMMM",
    /** "28 de diciembre de 2026": un periodo que cruza de año. */
    diaYMesYAno: "d 'de' MMMM 'de' yyyy",
    /** "15 ago": las pastillas estrechas (ausencias, cumpleaños). */
    diaYMesCorto: 'd MMM',
    /** El nombre accesible de una celda del mes: "martes, 25 de agosto". */
    celda: "EEEE, d 'de' MMMM",
    /** La fecha de un resultado de búsqueda, que puede ser de otro año. */
    resultado: "EEEE d 'de' MMMM yyyy",
    /** El título de la cabecera. En móvil, abreviado (ver `CalendarView`). */
    mesLargo: 'MMMM yyyy',
    mesCorto: 'MMM yyyy',
    diaLargo: "EEEE, d 'de' MMMM",
    diaCorto: 'EEE, d MMM',
    /** "sábado 20": dentro de una frase que ya dice el mes o no lo necesita (el enlace del detalle de Inicio, el título del tiempo de un día). */
    diaYNumero: 'EEEE d',
    /** Los dos extremos de una semana: "17 – 23 de agosto", o "31 de ago – 6 de septiembre" si cruza de mes. */
    semanaDesdeOtroMes: "d 'de' MMM",
    semanaDesdeOtroMesCorto: 'd MMM',
    semanaHasta: "d 'de' MMMM",
    semanaHastaCorto: 'd MMM',
  },

  /** Las letras de la cabecera del mes y de los días de una serie, de lunes a domingo. */
  iniciales: ['L', 'M', 'X', 'J', 'V', 'S', 'D'],

  /** Para contar una serie en una frase ("lunes, miércoles y viernes"). Por `getDay()`: 0 es el domingo. */
  semana: {
    plurales: ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'],
    y: 'y',
  },

  /** Los rótulos de la agenda (`tramoDeAgenda`). */
  tramos: {
    hoy: 'Hoy',
    manana: 'Mañana',
    estaSemana: 'Esta semana',
    laSemanaQueViene: 'La semana que viene',
    mes: 'MMMM',
    mesYAno: 'MMMM yyyy',
  },

  cabecera: {
    queEnsena: 'Qué enseña el calendario',
    anterior: { mes: 'Mes anterior', semana: 'Semana anterior', dia: 'Día anterior' },
    siguiente: { mes: 'Mes siguiente', semana: 'Semana siguiente', dia: 'Día siguiente' },
    hoy: 'Hoy',
  },

  apuntarAlgo: 'Apuntar algo',
  apuntarAlgoALas: (fecha: string, hora: string) => `Apuntar algo el ${fecha} a las ${hora}`,
  todoElDia: 'Todo el día',
  /**
   * La tira de los siete días encima de la semana, en el móvil: dice qué días se ven
   * y lleva a cualquiera. Cada botón se lee con la fecha entera (`formatos.celda`).
   */
  tiraDeLaSemana: {
    etiqueta: 'Ir a un día de la semana',
    aLaVista: (dia: string) => `${dia}, a la vista`,
  },
  /** La cabecera de cada columna de la semana: tocarla elige ese día para el `+` y para la vista Día. */
  elegirDia: (dia: string) => `Elegir ${dia}`,
  festivo: 'Festivo',
  tareas: (n: number) => (n === 1 ? '1 tarea' : `${n} tareas`),
  /** La etiqueta de quien falta, en el panel del día y en la franja de todo el día. */
  ausencia: {
    vacaciones: (nombre: string) => `${nombre} · vacaciones`,
    descanso: (nombre: string) => `${nombre} · descansa`,
    /**
     * El periodo entero, con su tipo delante: «Vacaciones del 15 al 21 de junio». Lo escribe
     * `periodoDeAusencia` con las fechas ya formateadas; `hasta` es la vista Día, que solo necesita el final.
     */
    periodo: {
      vacaciones: {
        el: (fecha: string) => `Vacaciones el ${fecha}`,
        del: (desde: string, hasta: string) => `Vacaciones del ${desde} al ${hasta}`,
        hasta: (fecha: string) => `Vacaciones hasta el ${fecha}`,
      },
      descanso: {
        el: (fecha: string) => `Descansa el ${fecha}`,
        del: (desde: string, hasta: string) => `Descansa del ${desde} al ${hasta}`,
        hasta: (fecha: string) => `Descansa hasta el ${fecha}`,
      },
    },
    /** El nombre accesible de una fila o una franja de ausencia, que la abre para editarla. */
    editar: (nombre: string, periodo: string) => `Editar: ${nombre} · ${periodo}`,
    /** Lo que dice una franja de la semana que empezó antes o sigue después de los días que se ven. */
    empezoAntes: 'empezó antes',
    sigueDespues: 'sigue después',
    /** Las ausencias de un día que no caben en la celda del mes: «+1». */
    otras: (n: number) => `+${n}`,
  },

  mes: {
    eligeUnDia: 'Elige un día para ver qué tiene.',
    verTodoLoQueViene: 'Ver todo lo que viene',
  },

  /** Una celda del mes. */
  celda: {
    aLas: (titulo: string, hora: string) => `${titulo}, a las ${hora}`,
    mas: (n: number) => `+${n} más`,
  },

  /** Lo que hay un día, en palabras, para la etiqueta accesible de la celda (`resumenDelDia`). */
  resumen: {
    planes: (n: number) => (n === 1 ? '1 plan' : `${n} planes`),
    familiaDeVacaciones: 'la familia de vacaciones',
    familiaDescansando: 'la familia descansando',
    /** Quién falta, con su nombre: «Carlos de vacaciones», «María descansa». */
    deVacaciones: (nombre: string) => `${nombre} de vacaciones`,
    descansa: (nombre: string) => `${nombre} descansa`,
    sinPlanes: 'sin planes',
  },

  panelDelDia: {
    queHay: (fecha: string) => `Qué hay el ${fecha}`,
    nadaApuntado: 'Nada apuntado.',
    /** Delante del día cuando lo es: «Mañana · Jueves 18 de junio». */
    hoy: 'Hoy',
    manana: 'Mañana',
  },

  agenda: {
    nombre: 'Agenda',
    porPersona: 'Agenda por persona',
    buscar: 'Buscar…',
    buscarEnElCalendario: 'Buscar en el calendario',
    ejes: { dia: 'Por día', persona: 'Por persona' },
    resultados: (n: number) => (n === 1 ? '1 resultado en todo el calendario' : `${n} resultados en todo el calendario`),
    sinCoincidencias: 'Sin coincidencias',
    ningunEventoCon: (busqueda: string) => `Ningún plan ni tarea con «${busqueda}»`,
    /** Qué es cada resultado del buscador, junto a su fecha. */
    tipoPlan: 'Plan',
    tipoTarea: 'Tarea',
    tipoAusencia: 'Ausencia',
    sinPlanes: 'Sin planes',
    /** El bloque de quien falta en los días de la agenda: cada periodo una vez, con su nombre y sus fechas. */
    ausencias: 'Ausencias',
    /** La fila del día elegido cuando no tiene nada: se entra en la agenda con él y debajo sigue lo siguiente. */
    diaSinNada: 'No hay planes ni tareas para este día.',
  },

  /** El nombre accesible de «2 tareas» en el eje, que abre las de ese día. */
  verTareasDelDia: (n: number, dia: string) => (n === 1 ? `Ver la tarea del ${dia}` : `Ver las ${n} tareas del ${dia}`),

  tareasDelDia: {
    atrasada: 'Atrasada',
    todasAtrasadas: (n: number) => (n === 1 ? '1 tarea atrasada' : `${n} tareas atrasadas`),
    atrasadas: (n: number) => (n === 1 ? '1 atrasada' : `${n} atrasadas`),
    ocultar: 'Ocultar las tareas',
  },

  /** El bloque "Vacaciones y descansos" (`Availability`). */
  ausencias: {
    titulo: 'Vacaciones y descansos',
    /** Lo que se dice de quien falta, según cuándo. `fecha` va ya escrita ("15 ago"). */
    vacaciones: {
      hoy: 'de vacaciones hoy',
      manana: 'de vacaciones mañana',
      el: (fecha: string) => `de vacaciones el ${fecha}`,
      hasta: (fecha: string) => `de vacaciones hasta el ${fecha}`,
      del: (desde: string, hasta: string) => `de vacaciones del ${desde} al ${hasta}`,
    },
    descanso: {
      hoy: 'descansa hoy',
      manana: 'descansa mañana',
      el: (fecha: string) => `descansa el ${fecha}`,
      hasta: (fecha: string) => `descansa hasta el ${fecha}`,
      del: (desde: string, hasta: string) => `descansa del ${desde} al ${hasta}`,
    },
    editar: (titulo: string, nombre: string, estado: string) => `Editar ${titulo}: ${nombre} ${estado}`,
  },

  /** El bloque de cumpleaños de debajo del mes. */
  cumples: {
    titulo: 'Cumpleaños',
    hoy: 'hoy',
    manana: 'mañana',
    el: (fecha: string) => `el ${fecha}`,
    /** `edad` llega ya escrita ("8 años"), o null si no se sabe el año. */
    cuandoYEdad: (cuando: string, edad: string | null) => (edad ? `${cuando}, ${edad}` : cuando),
    editar: (nombre: string, detalle: string) => `Editar el cumpleaños de ${nombre}: ${detalle}`,
    yaPasaron: (n: number) => (n === 1 ? '1 que ya pasó' : `${n} que ya pasaron`),
  },

  /** El sheet de un evento. */
  evento: {
    editar: 'Editar lo apuntado',
    apuntarCumple: 'Apuntar un cumpleaños',
    apuntarEnElCalendario: 'Apuntar en el calendario',
    eliminar: 'Eliminar',
    confirmar: 'Confirmar',
    queEs: 'Qué es',
    tipos: {
      evento: 'Un plan',
      vacaciones: 'Vacaciones',
      descanso: 'Descanso',
      festivo: 'Festivo',
      cumple: 'Cumpleaños',
      /** No es un evento: cambia al formulario de Tareas con el día y el título ya puestos. */
      tarea: 'Una tarea',
    },
    /** La línea de arriba al apuntar (27-12-2026): para qué día se apunta, antes de escribir nada. */
    paraElDia: (dia: string) => `Se apunta el ${dia}`,
    formatoParaElDia: "EEEE d 'de' MMMM",
    cambiarDia: 'Cambiar el día',
    /** Debajo de la campana cuando no hay aviso: qué hace y a quién le llega. */
    sinAvisoExplica: 'Toca la campana para avisar a quien tenga los avisos activados en Ajustes.',
    deQuien: 'De quién',
    tituloOpcional: 'Título (opcional)',
    titulo: 'Título',
    /** Con qué nombre se guarda si no se escribe ninguno. Lo que se guarda sigue en castellano (`eventTitleOr`). */
    placeholders: {
      vacaciones: 'Vacaciones',
      descanso: 'Descanso',
      festivo: 'Festivo',
      cumple: 'Abuela Carmen',
      evento: '¿Qué ocurre?',
    },
    descripcion: 'Descripción (opcional)',
    descripcionPlaceholder: 'Lugar, notas…',
    desde: 'Desde',
    hasta: 'Hasta',
    dia: 'Día',
    anoDeNacimiento: 'Año de nacimiento',
    fecha: 'Fecha',
    inicio: 'Inicio',
    fin: 'Fin',
    sinHoraEsTodoElDia: 'Si dejas la hora vacía, se guardará como «Todo el día».',

    guardarCambios: 'Guardar cambios',
    apuntarCumpleanos: 'Apuntar cumpleaños',
    apuntarDias: (n: number) => (n === 1 ? 'Apuntar 1 día' : `Apuntar ${n} días`),
    apuntarVacaciones: 'Apuntar vacaciones',
    apuntarDescanso: 'Apuntar descanso',
    apuntarFestivo: 'Apuntar festivo',
    apuntar: 'Apuntar',

    /** El aviso de un plan con hora, por los minutos de antelación (ver `ANTELACIONES_DE_AVISO`). */
    avisar: 'Avisar',
    sinAviso: 'Sin aviso',
    antelaciones: { 15: '15 minutos antes', 30: '30 minutos antes', 60: '1 hora antes', 1440: '1 día antes' },
    leLlega: 'Le llega a quien tenga los avisos activados en Ajustes.',

    errores: {
      algunDia: 'Selecciona al menos un día',
      fechaDeFin: 'Indica la fecha de fin',
      finAntesDelInicio: 'La fecha de fin debe ser posterior a la fecha de inicio',
      maximo52Semanas: 'El período máximo es 52 semanas',
      ningunEvento: 'No se crearán eventos con esta configuración',
      anoFinal: 'El año final debe ser igual o posterior al año de inicio',
      ultimoDia: 'El último día no puede ser anterior al primero',
    },
  },

  /** Borrar un evento que se repite. */
  borrarSerie: {
    seRepite: 'Este evento se repite',
    queEliminar: '¿Qué quieres eliminar?',
    soloEste: 'Eliminar solo este',
    todaLaSerie: 'Eliminar toda la serie',
    cancelar: 'Cancelar',
  },

  /** La parte de "esto se repite" del sheet. */
  repeticion: {
    titulo: 'Repetición',
    opciones: { none: 'No se repite', weekly: 'Cada semana', yearly: 'Cada año' },
    repetirLosDias: 'Repetir los días',
    terminaEl: 'Termina el',
    repetirHastaElAno: 'Repetir hasta el año',
    /** Cada semana o una sí y otra no, en el selector de la serie. */
    cada: 'Cada',
    cadaSemana: 'Semana',
    cadaDosSemanas: '2 semanas',
    opcional: '(opcional)',
    /**
     * Va detrás del título del evento, en negrita. `dias` llega ya unido ("lunes y jueves").
     * `alternas`: una semana sí y otra no. `sinFin`: no se ha puesto fecha y se llena el máximo.
     */
    semanal: (dias: string, fin: string, alternas: boolean, sinFin: boolean) =>
      `se añadirá los ${dias}${alternas ? ', una semana sí y otra no,' : ''} ${sinFin ? 'durante las próximas 52 semanas, hasta' : 'hasta'} el ${fin}.`,
    anual: (ano: number) => `se añadirá cada año el mismo día hasta ${ano}.`,
    seCrearan: (n: number) => (n === 1 ? 'Se crearán 1 evento.' : `Se crearán ${n} eventos.`),
    elEvento: 'El evento',
    porSeparado: 'Podrás editar cada evento por separado.',
  },

  /** El tiempo de cada día (`ChipTiempo`), de la ciudad que la familia elige en Ajustes. */
  tiempo: {
    estados: {
      despejado: 'Despejado',
      pocasNubes: 'Pocas nubes',
      nubesYClaros: 'Nubes y claros',
      cubierto: 'Cubierto',
      niebla: 'Niebla',
      llovizna: 'Llovizna',
      lluvia: 'Lluvia',
      nieve: 'Nieve',
      chubascos: 'Chubascos',
      chubascosDeNieve: 'Chubascos de nieve',
      tormenta: 'Tormenta',
    },
    /** Lo que lee un lector de pantalla y lo que sale al dejar el ratón encima: todo dicho con palabras. */
    etiqueta: (estado: string, max: number, min: number, lluvia: number | null, cuando?: string | null) =>
      `${estado}, máxima ${max}°, mínima ${min}°${lluvia === null || lluvia === undefined ? '' : `, ${lluvia} % de probabilidad de lluvia`}${cuando ? `, lluvia ${cuando}` : ''}`,
    /** Al final del detalle del día, cuando la probabilidad merece decirse. */
    lluvia: (porcentaje: number) => `${porcentaje} % de lluvia`,
    /** Las horas en que llueve ese día (de 0 a 23; la segunda es la hora en que acaba), tras el porcentaje: `57 % de lluvia · de 16 a 19 h` en la línea de Día. */
    tramo: (desde: number, hasta: number) => `de ${desde} a ${hasta} h`,
    /** El mismo tramo en corto, para donde no cabe la frase: la cabecera de cada día de la semana y el tiempo de Inicio (`16–19 h`). */
    tramoCorto: (desde: number, hasta: number) => `${desde}–${hasta} h`,
    /**
     * Dos tramos (27-12-2026, `tramosDeLluvia`): «de 8 a 9 y de 17 a 19 h». Con uno se usa `tramo`, y
     * con más es `intermitente`: lo elige `cuandoLlueve` (`src/lib/tiempo.ts`). En corto, «8–9 · 17–19 h».
     */
    dosTramos: (desde: number, hasta: number, desde2: number, hasta2: number) => `de ${desde} a ${hasta} y de ${desde2} a ${hasta2} h`,
    dosTramosCortos: (desde: number, hasta: number, desde2: number, hasta2: number) => `${desde}–${hasta} · ${desde2}–${hasta2} h`,
    /** Con más de dos tramos: no se enumeran, se dice que va y viene (el detalle, por horas en Día). */
    intermitente: 'intermitente',
    lluviaIntermitente: 'Lluvia intermitente',
    /**
     * La lluvia de hoy en Inicio, con palabras y sin prometer: «Lluvia posible de 16 a 19 h · hasta 57 %».
     * El porcentaje es **el más alto de esas horas**, no el del día entero.
     */
    lluviaPosible: (cuando: string) => `Lluvia posible ${cuando}`,
    /** «Hasta 57 %»: la más alta de las horas con lluvia, con mayúscula porque abre su grupo tras el «·». */
    hasta: (maxima: number) => `Hasta ${maxima} %`,
    /** En el detalle del día: un 0 % no es lo mismo que no saberlo, ni que no haber llegado aún a las horas. */
    sinLluvia: 'sin lluvia',
    lluviaSinDato: 'lluvia sin dato',
    sinHorasAun: 'sin detalle por horas aún',
    /** De dónde es el tiempo y dónde se cambia: es la ciudad de la casa, no la ubicación del móvil. */
    deLaCiudad: (ciudad: string) => `El tiempo de ${ciudad}, la ciudad de la casa`,
    seCambiaEnAjustes: 'Se cambia en Ajustes → Casa',
    verDetalle: (ciudad: string) => `Ver el tiempo de hoy en ${ciudad} con detalle`,
    /** Lo que lee un lector de pantalla de **una hora** del eje de la vista Día (el dibujo y los números van a la vista, no al lector). */
    deLaHora: (hora: number, estado: string, temp: number, lluvia: number | null) =>
      `A las ${hora}:00: ${estado}, ${temp}°${lluvia === null || lluvia === undefined ? '' : `, ${lluvia} % de probabilidad de lluvia`}`,
    /** El botón de la línea del día que despliega el tiempo de cada hora en el canal del eje (vista Día). */
    porHoras: 'Por horas',
    /** El sheet del tiempo de un día (`TiempoDelDiaSheet`), que abre tocar el tiempo de Inicio. */
    tituloDeHoy: 'El tiempo de hoy',
    tituloDelDia: (dia: string) => `El tiempo del ${dia}`,
    maxima: (grados: number) => `Máxima ${grados}°`,
    minima: (grados: number) => `Mínima ${grados}°`,
    /** Las dos temperaturas en corto, en la fila del tiempo de Inicio: «Madrid · Máx. 18° · Mín. 14°». */
    maximaCorta: (grados: number) => `Máx. ${grados}°`,
    minimaCorta: (grados: number) => `Mín. ${grados}°`,
    /**
     * La tercera línea del tiempo de Inicio, solo si un plan con hora cae en un tramo de lluvia: «Coincide con
     * Reunión de vecinos a las 18:30». Va en tres trozos porque el título es el que se recorta si no cabe, y la
     * hora no. Con varios se cuentan: los nombres están en el detalle.
     */
    coincideCon: 'Coincide con',
    aLas: (hora: string) => `a las ${hora}`,
    coincidenPlanes: (n: number) => `Coincide con ${n} planes`,
    /** Un plan con hora que cae en un tramo de lluvia: «Reunión de vecinos, a las 18:30, coincide con la lluvia de 17 a 19 h». */
    coincideConLaLluvia: (titulo: string, hora: string, cuando: string) => `${titulo}, a las ${hora}, coincide con la lluvia ${cuando}`,
    verPorHoras: 'Ver por horas',
    /** La tira del sheet del tiempo con cada hora del día (28-12-2026): su nombre para el lector, y la hora en corto. */
    horaAHora: 'Hora a hora',
    horaCorta: (hora: number) => `${hora} h`,
    /** El día de la cabecera pegada de la semana, cuando tiene tiempo: lo elige y enseña su tiempo entero. `dia`: «miércoles, 17 de junio». */
    verTiempoDe: (dia: string) => `Elegir ${dia} y ver su tiempo`,
    /** Junto a un plan de la agenda cuya hora pisa un tramo de lluvia (solo con las horas del día). */
    posibleLluvia: 'Posible lluvia',
    /**
     * Lo que dice un plan de la agenda que cae en la lluvia (`lluviaDelPlan`), nunca con el porcentaje del día:
     * si empieza con la lluvia en marcha, el de su hora («Posible lluvia · 57 % a las 18:30»); si la lluvia
     * llega después, el trozo del plan que cae en ella («Posible lluvia de 17 a 18 h · hasta 57 %»).
     */
    lluviaALaHora: (porcentaje: number, hora: string) => `Posible lluvia · ${porcentaje} % a las ${hora}`,
    lluviaEnLaFranja: (cuando: string, maxima: number) => `Posible lluvia ${cuando} · hasta ${maxima} %`,
  },
}
