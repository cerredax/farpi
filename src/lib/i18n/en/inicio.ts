import type { inicio as es } from '../es/inicio'

export const inicio: typeof es = {
  saludo: {
    manana: 'Good morning',
    tarde: 'Good afternoon',
    noche: 'Good evening',
  },
  formatoFecha: 'EEEE, d MMMM',
  calmaTotal: 'A quiet day ahead. The house can breathe a little.',
  sinAgenda: 'Nothing on the calendar today',
  apuntarUnPlan: 'Add a plan',
  anadirA: (cesta: string) => `Add to ${cesta}`,

  siguiente: {
    etiqueta: 'Next',
    enCurso: 'Now',
    faltan: (duracion: string) => `in ${duracion}`,
  },

  alta: {
    boton: 'Add for today',
    titulo: 'What do you want to add?',
    plan: 'A plan',
    tarea: 'A task',
    enCesta: (cesta: string) => `Something on ${cesta}`,
  },

  planesDeHoy: 'Today’s plans',

  verCalendario: 'See calendar',
  verDiaEnCalendario: (dia: string) => `See ${dia} in the calendar`,
  todoElDia: 'All day',
  siguientePlan: 'Next on the calendar:',
  verPlanesTerminados: (n: number) => n === 1 ? 'See the past plan' : `See all ${n} past plans`,
  plegarPlanesTerminados: 'Collapse past plans',

  cumpleHoy: {
    deNombre: (nombre: string) => `It's ${nombre}'s birthday today`,
    conEdad: (nombre: string, edad: number) => `${nombre} turns ${edad} today`,
    varios: 'Birthdays today',  },

  tareasDeHoy: {
    titulo: 'Today’s tasks',
    formatoAtrasada: 'd MMM',
    atrasada: (fecha: string) => `Overdue · ${fecha}`,
    yMas: (n: number) => (n === 1 ? 'And 1 more' : `And ${n} more`),
  },

  menu: {
    titulo: 'Meals',
    verResto: 'See the rest of today’s menu',
    resumir: 'Collapse today’s menu',
    verMenuSemanal: 'See weekly menu',
  },

  papeles: {
    formatoFecha: 'd MMMM',
    caducoEl: (nombre: string, fecha: string) => `“${nombre}” expired on ${fecha}`,
    caducaEl: (nombre: string, fecha: string) => `“${nombre}” expires on ${fecha}`,
    varios: (caducados: number, pronto: number) => {
      const partes: string[] = []
      if (caducados === 1) partes.push('one document has expired')
      else if (caducados > 1) partes.push(`${caducados} documents have expired`)
      if (pronto === 1) partes.push('one expires soon')
      else if (pronto > 1) partes.push(`${pronto} expire soon`)
      const frase = partes.join(' and ')
      return frase.charAt(0).toUpperCase() + frase.slice(1)
    },
  },

  avisos: {
    titulo: 'Turn on notifications',
    explicacion: "We'll let you know about the household's plans, tasks and birthdays on this phone.",
    activar: 'Turn on notifications',
    ahoraNo: 'Not now',
    activando: 'Turning on…',
    noSePudo: "Couldn't turn them on. Try from Settings.",
  },

  cesta: {
    titulo: 'Household lists',
    vacia: 'The basket is empty, for now',
    apuntarEn: (cesta: string) => `Add something to ${cesta}`,
    apuntarEnLaLista: 'Add something to the list',
    verTodas: 'Go to Lists',
    verLoQueFalta: 'See everything that is needed',
    vaA: (cesta: string) => `It goes to ${cesta}, the list with the most things needed. To choose another, “See everything that is needed”.`,
    yaTeneis: (texto: string) => `You've got "${texto}", remove it from what's missing`,
  },

  tareas: {
    titulo: 'Everything else to do',
    verTodas: 'See all tasks',
    formatoDia: "EEEE d",
    enLaSemana: (n: number, dia: string) => n === 1 ? `One for ${dia} is up in the week` : `${n} for ${dia} are up in the week`,
  },

  semana: {
    titulo: 'This week',
    anadirAl: (dia: string) => `Add to ${dia}`,
  },

  cumples: {
    titulo: 'Birthdays',
    verLaFamilia: 'See the family',
  },
}
