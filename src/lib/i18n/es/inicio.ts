/** Inicio: la tarjeta de hoy y las secciones de debajo. */
export const inicio = {
  /** El saludo de la tarjeta de hoy, por el tramo del día (`getGreeting`). */
  saludo: {
    manana: 'Buenos días',
    tarde: 'Buenas tardes',
    noche: 'Buenas noches',
  },
  /** La fecha de la cabecera de la app, que en Inicio la dice donde las demás pantallas dicen su nombre. */
  formatoFecha: "EEEE, d 'de' MMMM",
  /** Un día vacío con la casa al día. */
  calmaTotal: 'Hoy pinta tranquilo. La casa respira un poco.',
  /** Un día sin nada a una hora pero con cosas pendientes debajo. */
  sinAgenda: 'Un día sin agenda',
  /** El enlace bajo el mensaje de «un día sin agenda» (solo escritorio). */
  apuntarUnPlan: 'Apuntar un plan',
  /** El título del sheet de apuntar algo en la cesta. */
  anadirA: (cesta: string) => `Añadir a ${cesta}`,

  /**
   * La línea de lo siguiente, en la cabecera de la tarjeta: «Siguiente: Reunión de
   * vecinos, 18:30 · en 4 h». La duración la escribe `duracionCorta`; aquí solo la
   * preposición. `enCurso` sustituye a «Siguiente» cuando el plan ya ha empezado.
   */
  siguiente: {
    etiqueta: 'Siguiente',
    enCurso: 'Ahora',
    faltan: (duracion: string) => `en ${duracion}`,
  },

  /** El `+` de la tarjeta del día y lo que ofrece. */
  alta: {
    /** El `+` de la tarjeta de hoy, **con la etiqueta a la vista**: lo que apunta va a hoy (27-12-2026). */
    boton: 'Apuntar para hoy',
    titulo: '¿Qué quieres apuntar?',
    plan: 'Un plan',
    tarea: 'Una tarea',
    enCesta: (cesta: string) => `Algo en ${cesta}`,
  },

  /** El rótulo de la columna de planes. En móvil solo lo oyen los lectores de pantalla. */
  planesDeHoy: 'Planes de hoy',

  verCalendario: 'Ver calendario',
  /** El pie del detalle de «Esta semana»: dice qué día abre en la vista Día. `dia` llega ya escrito («sábado 20»). */
  verDiaEnCalendario: (dia: string) => `Ver el ${dia} en el calendario`,
  todoElDia: 'Todo el día',
  siguientePlan: 'Próximo plan:',
  verPlanesTerminados: (n: number) => n === 1 ? 'Ver el plan terminado' : `Ver los ${n} planes terminados`,
  plegarPlanesTerminados: 'Plegar planes terminados',

  cumpleHoy: {
    deNombre: (nombre: string) => `Hoy es el cumple de ${nombre}`,
    conEdad: (nombre: string, edad: number) =>
      `Hoy ${nombre} cumple ${edad === 1 ? '1 año' : `${edad} años`}`,
    /** El título de la tarjeta cuando hoy cumplen varios. */
    varios: 'Hoy cumplen años',  },

  tareasDeHoy: {
    titulo: 'Tareas de hoy',
    formatoAtrasada: 'd MMM',
    atrasada: (fecha: string) => `Atrasada · ${fecha}`,
    yMas: (n: number) => (n === 1 ? 'Y una más' : `Y ${n} más`),
  },

  menu: {
    titulo: 'Comidas',
    verResto: 'Ver el resto de hoy',
    resumir: 'Plegar el menú de hoy',
    verMenuSemanal: 'Ver menú semanal',
  },

  papeles: {
    formatoFecha: "d 'de' MMMM",
    caducoEl: (nombre: string, fecha: string) => `«${nombre}» caducó el ${fecha}`,
    caducaEl: (nombre: string, fecha: string) => `«${nombre}» caduca el ${fecha}`,
    /** Con varios papeles ya no cabe cuál, así que se cuentan. */
    varios: (caducados: number, pronto: number) => {
      const partes: string[] = []
      if (caducados === 1) partes.push('un papel ha caducado')
      else if (caducados > 1) partes.push(`${caducados} papeles han caducado`)
      if (pronto === 1) partes.push('uno caduca pronto')
      else if (pronto > 1) partes.push(`${pronto} caducan pronto`)
      const frase = partes.join(' y ')
      return frase.charAt(0).toUpperCase() + frase.slice(1)
    },
  },

  /** La tarjeta que ofrece activar los avisos, mientras nadie los haya pedido. */
  avisos: {
    titulo: 'Activa los avisos',
    explicacion: 'Te avisamos de los planes, tareas y cumpleaños de la casa en este móvil.',
    activar: 'Activar avisos',
    ahoraNo: 'Ahora no',
    activando: 'Activando…',
    noSePudo: 'No se pudo activar. Prueba desde Ajustes.',
  },

  cesta: {
    titulo: 'Listas de casa',
    vacia: 'La cesta está vacía, de momento',
    apuntarEn: (cesta: string) => `Apuntar algo en ${cesta}`,
    apuntarEnLaLista: 'Apuntar algo en la lista',
    verTodas: 'Ir a Listas',
    /** Abre Listas en «Lo que falta» (27-12-2026): sustituye al pliegue «Ver todas las listas». */
    verLoQueFalta: 'Ver todo lo que falta',
    /** Bajo el título del sheet de apuntar desde Inicio: por qué va a esa lista. */
    vaA: (cesta: string) => `Va a ${cesta}, la lista con más cosas pendientes. Para elegir otra, «Ver todo lo que falta».`,
    yaTeneis: (texto: string) => `Ya tenéis "${texto}", quitar de lo que falta`,
  },

  tareas: {
    titulo: 'Lo demás por hacer',
    verTodas: 'Ver todas las tareas',
    /** Las del día elegido en «Esta semana», que se ven arriba y aquí no se repiten. */
    formatoDia: "EEEE d",
    enLaSemana: (n: number, dia: string) => n === 1 ? `Una del ${dia} está arriba, en la semana` : `${n} del ${dia} están arriba, en la semana`,
  },

  /** Lo que viene, como una semana (`SemanaDeInicio`). */
  semana: {
    titulo: 'Esta semana',
    /** Apuntar un plan en el día elegido de la semana. `dia` llega ya escrito («martes 29»). */
    anadirAl: (dia: string) => `Añadir al ${dia}`,
  },

  cumples: {
    titulo: 'Cumpleaños',
    verLaFamilia: 'Ver la familia',
  },
}
