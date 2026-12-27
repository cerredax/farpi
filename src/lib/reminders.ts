import { capitalize } from './text'

/**
 * El texto del aviso de las siete de la mañana, hora de Madrid.
 *
 * Vive aquí y no dentro de `api/cron/reminders` por lo de siempre: es lógica
 * pura que hay que poder probar sin levantar nada, y era la única parte del
 * aviso sin un test detrás. La ruta se queda con lo suyo —consultar y enviar— y
 * el qué se lee, con sus reglas de plural y de puntuación, se prueba aparte.
 */

/** Un plan de hoy, con lo justo que el aviso necesita de él. */
export interface PlanDelAviso {
  titulo: string
  /**
   * Cuándo empieza, en ISO. `null` cuando ocupa el día entero: ahí no hay hora
   * que decir, y poner la de `start_at` sería inventarse las 00:00.
   */
  empiezaEn: string | null
}

/**
 * Cuántos planes se nombran antes de pasar a contarlos.
 *
 * Tres caben en el renglón y medio que Android enseña sin desplegar. A partir de
 * ahí la frase deja de leerse de un vistazo, que es lo único que se le pide a una
 * notificación, así que el cuarto y siguientes van como "y 2 más".
 */
const MAX_PLANES_NOMBRADOS = 3

/**
 * La hora, en la de la familia, a la que sale el aviso: las siete.
 *
 * Vercel programa los crons en UTC y Madrid cambia de hora dos veces al año, así
 * que ninguna hora UTC son las siete todo el año: son las 05:00 en verano y las
 * 06:00 en invierno. `vercel.json` lanza el cron en las dos, y cada vez la ruta
 * pregunta esto: la que cae a las siete avisa y la otra solo hace el
 * mantenimiento. En el plan Hobby el cron salta en cualquier minuto de su hora,
 * así que "a las siete" quiere decir entre las 07:00 y las 07:59.
 */
export const HORA_DEL_AVISO = 7

/** Si `ahora`, en el reloj de la familia, cae dentro de la hora del aviso. */
export function esLaHoraDelAviso(ahora: Date, timeZone: string, hora = HORA_DEL_AVISO): boolean {
  const enLaCasa = new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(ahora)
    .find(p => p.type === 'hour')?.value
  return Number(enLaCasa) === hora
}

/** "Martes 15". El día en el calendario de la familia, no en el del servidor. */
export function tituloDelAviso(ahora: Date, timeZone: string): string {
  const partes = new Intl.DateTimeFormat('es-ES', { timeZone, weekday: 'long', day: 'numeric' })
    .formatToParts(ahora)
  const diaSemana = partes.find(p => p.type === 'weekday')?.value ?? ''
  const numero = partes.find(p => p.type === 'day')?.value ?? ''
  return capitalize(`${diaSemana} ${numero}`.trim())
}

/**
 * "16:30", en la zona de la familia.
 *
 * No sirve `extractTime` de `date-utils`: esa lee la hora **del que mira**, y
 * quien mira aquí es una función de Vercel que va en UTC. A las 16:30 de Madrid
 * le diría a la familia que su cita es a las 14:30.
 */
export function horaDelPlan(empiezaEn: string, timeZone: string): string {
  const fecha = new Date(empiezaEn)
  if (Number.isNaN(fecha.getTime())) return ''
  return new Intl.DateTimeFormat('es-ES', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(fecha)
}

/**
 * Los planes en el orden en que se viven: primero lo que ocupa el día entero,
 * después por la hora a la que empieza. Es el mismo orden que la agenda.
 */
function porOrdenDelDia(planes: PlanDelAviso[]): PlanDelAviso[] {
  return [...planes].sort((a, b) => {
    if (a.empiezaEn === null && b.empiezaEn === null) return 0
    if (a.empiezaEn === null) return -1
    if (b.empiezaEn === null) return 1
    return a.empiezaEn.localeCompare(b.empiezaEn)
  })
}

/** "a, b y c". La coma del final no se pone: en español no hay coma de Oxford. */
function unirConY(piezas: string[]): string {
  if (piezas.length === 0) return ''
  if (piezas.length === 1) return piezas[0]
  return `${piezas.slice(0, -1).join(', ')} y ${piezas[piezas.length - 1]}`
}

function tareasEnPalabras(tareas: number): string {
  return tareas === 1 ? '1 tarea pendiente' : `${tareas} tareas pendientes`
}

/** El nombre del plan con su hora entre paréntesis: "Dentista (16:30)". */
function planConHora(plan: PlanDelAviso, timeZone: string): string {
  const titulo = plan.titulo.trim() || 'Un plan'
  const hora = plan.empiezaEn === null ? '' : horaDelPlan(plan.empiezaEn, timeZone)
  return hora ? `${titulo} (${hora})` : `${titulo} (todo el día)`
}

/**
 * Qué hay hoy, dicho por su nombre.
 *
 * Hasta el 15-09-2026 esto contaba en vez de nombrar —"Tenéis 1 evento para
 * hoy"—, y a las nueve de la mañana obligaba a abrir la app para saber cuál era.
 * Nombrarlo tiene un precio que se aceptó a sabiendas: el aviso se lee en la
 * pantalla de bloqueo, así que el título del plan se ve sin desbloquear.
 *
 * Cuando hay un solo plan y nada más, la frase se escribe entera ("Dentista, a
 * las 16:30."); en cuanto hay más de una cosa que decir, todas van en lista con
 * la hora entre paréntesis, que es lo único que se lee de un vistazo.
 */
export function fraseDeLoDeHoy(planes: PlanDelAviso[], tareas: number, timeZone: string): string {
  const ordenados = porOrdenDelDia(planes)
  const nombrados = ordenados.slice(0, MAX_PLANES_NOMBRADOS)
  const sinNombrar = ordenados.length - nombrados.length

  const piezas = nombrados.map(plan => planConHora(plan, timeZone))
  if (sinNombrar > 0) piezas.push(`${sinNombrar} más`)
  if (tareas > 0) piezas.push(tareasEnPalabras(tareas))

  if (piezas.length === 0) return ''

  // Un solo plan y nada que añadir: se escribe como se diría en voz alta, sin
  // paréntesis. Es el caso más frecuente en una casa y el que peor queda en lista.
  if (ordenados.length === 1 && piezas.length === 1) {
    const [plan] = ordenados
    const titulo = plan.titulo.trim() || 'Un plan'
    const hora = plan.empiezaEn === null ? '' : horaDelPlan(plan.empiezaEn, timeZone)
    return hora ? `${titulo}, a las ${hora}.` : `${titulo}, todo el día.`
  }

  // Sin ningún plan que nombrar, solo quedan tareas: ahí hace falta el verbo,
  // porque "2 tareas pendientes." a secas no es una frase.
  if (ordenados.length === 0) return `Tenéis ${unirConY(piezas)}.`

  return `${unirConY(piezas)}.`
}

/**
 * Lo que caduca, en frase aparte.
 *
 * No es de hoy: es un aviso con margen, y colarlo en la frase de "para hoy" haría
 * correr por algo que aún no corre prisa. Y lo ya vencido no puede decir que
 * "caduca este mes", así que son dos frases y no una.
 */
export function fraseDeLoQueCaduca(vencidos: number, porVencer: number): string {
  const avisos: string[] = []
  if (vencidos > 0) {
    avisos.push(vencidos === 1 ? '1 documento está caducado.' : `${vencidos} documentos están caducados.`)
  }
  if (porVencer > 0) {
    avisos.push(porVencer === 1 ? '1 documento caduca este mes.' : `${porVencer} documentos caducan este mes.`)
  }
  return avisos.join(' ')
}

export interface DatosDelAviso {
  /** La felicitación de cumpleaños ya escrita, o cadena vacía si hoy no hay. */
  felicitacion: string
  /** El cumpleaños de mañana ya escrito, o cadena vacía si mañana no cumple nadie. */
  cumplesDeManana?: string
  planes: PlanDelAviso[]
  tareas: number
  documentosVencidos: number
  documentosPorVencer: number
}

/**
 * El aviso entero: título y cuerpo.
 *
 * El cumpleaños abre el cuerpo. Es lo único de los tres que **caduca el mismo
 * día** —una tarea se hace por la tarde, un papel caduca dentro de un mes—, y
 * leído detrás de "Dentista (16:30)" se queda en la línea que ya nadie mira.
 * El de mañana va justo detrás, por la misma razón: es el que da tiempo a
 * comprar el regalo, y detrás de tres planes Android ya no lo enseña.
 */
export function avisoDelDia(datos: DatosDelAviso, ahora: Date, timeZone: string): { title: string; body: string } {
  const body = [
    datos.felicitacion,
    datos.cumplesDeManana ?? '',
    fraseDeLoDeHoy(datos.planes, datos.tareas, timeZone),
    fraseDeLoQueCaduca(datos.documentosVencidos, datos.documentosPorVencer),
  ].filter(Boolean).join(' ')

  return { title: tituloDelAviso(ahora, timeZone), body }
}

// ─── Qué avisos quiere cada dispositivo ───────────────────────────────────────

/**
 * Los tres avisos que se pueden apagar, por dispositivo (`push_subscriptions`).
 *
 * Son por dispositivo y no por cuenta porque la suscripción lo es: quien quiere
 * el resumen en el móvil y nada en el portátil de la oficina lo tiene que poder
 * decir. `cumples` cubre la felicitación de hoy y el de mañana, aunque vayan dentro
 * del resumen de las siete: son lo único que a mucha gente le basta recibir.
 */
export interface PreferenciasDeAvisos {
  resumen: boolean
  eventos: boolean
  cumples: boolean
  /** No qué avisos, sino cómo se leen: con el contenido oculto, todos dicen lo mismo (`cargaDelAviso`). */
  ocultar: boolean
}

/** Lo que había antes de poder elegir, y con lo que nace una suscripción nueva. */
export const PREFERENCIAS_POR_DEFECTO: PreferenciasDeAvisos = { resumen: true, eventos: true, cumples: true, ocultar: false }

/** Las claves de `PreferenciasDeAvisos` y la columna de cada una. */
export const COLUMNA_DE_PREFERENCIA = {
  resumen: 'notify_daily',
  eventos: 'notify_events',
  cumples: 'notify_birthdays',
  ocultar: 'hide_content',
} as const satisfies Record<keyof PreferenciasDeAvisos, string>

/**
 * Lo que llega por la red, reducido a lo que se puede guardar: solo claves
 * conocidas y solo booleanos. `null` si no queda ninguna, para que la ruta
 * conteste 400 en vez de un `update` vacío.
 */
export function preferenciasValidas(entrada: unknown): Partial<PreferenciasDeAvisos> | null {
  if (typeof entrada !== 'object' || entrada === null) return null
  const salida: Partial<PreferenciasDeAvisos> = {}
  for (const clave of Object.keys(COLUMNA_DE_PREFERENCIA) as (keyof PreferenciasDeAvisos)[]) {
    const valor = (entrada as Record<string, unknown>)[clave]
    if (typeof valor === 'boolean') salida[clave] = valor
    else if (valor !== undefined) return null
  }
  return Object.keys(salida).length > 0 ? salida : null
}

/**
 * El resumen de las siete tal y como lo quiere un dispositivo, o `null` si no le
 * toca ningún aviso hoy.
 *
 * Sin el resumen se queda solo lo de los cumpleaños; sin cumpleaños, el resumen
 * pierde esas frases. Con las dos cosas apagadas no sale nada. Que el resultado
 * esté vacío también es `null`: un aviso sin cuerpo es peor que callar.
 */
export function datosSegunPreferencias(
  datos: DatosDelAviso,
  preferencias: Pick<PreferenciasDeAvisos, 'resumen' | 'cumples'>,
): DatosDelAviso | null {
  const filtrados: DatosDelAviso = {
    felicitacion: preferencias.cumples ? datos.felicitacion : '',
    cumplesDeManana: preferencias.cumples ? (datos.cumplesDeManana ?? '') : '',
    planes: preferencias.resumen ? datos.planes : [],
    tareas: preferencias.resumen ? datos.tareas : 0,
    documentosVencidos: preferencias.resumen ? datos.documentosVencidos : 0,
    documentosPorVencer: preferencias.resumen ? datos.documentosPorVencer : 0,
  }
  const vacio =
    !filtrados.felicitacion && !filtrados.cumplesDeManana && filtrados.planes.length === 0 &&
    filtrados.tareas === 0 && filtrados.documentosVencidos === 0 && filtrados.documentosPorVencer === 0
  return vacio ? null : filtrados
}

// ─── El contenido del aviso, a la vista o no ─────────────────────────────────

/**
 * Lo que dice un aviso con el contenido oculto. Sin nombres, planes ni horas: en
 * una pantalla de bloqueo que ve cualquiera, «Dentista de Lucía a las 17:00» o
 * «Mañana cumple Carlos» dicen demasiado. Lo mismo para todos los tipos, para que
 * tampoco se deduzca nada de cuál ha llegado.
 */
export const AVISO_SIN_CONTENIDO = { title: 'Farpi', body: 'Tienes un recordatorio de Farpi.' } as const

/** Lo que viaja al service worker (`public/sw.js`, evento `push`). */
export interface CargaDelAviso {
  title: string
  body: string
  url: string
  /** El emoji y la imagen del aviso. Con el contenido oculto no va: un 🎂 ya cuenta algo. */
  tipo?: 'dia' | 'cumple' | 'evento'
  /** El id de una prueba, para que la ventana confirme que llegó. */
  prueba?: string
}

/**
 * La carga tal y como la quiere un dispositivo. Con `ocultar`, título y cuerpo
 * genéricos y sin tipo; se conservan la URL —no se ve, es a dónde lleva al
 * tocarlo— y el id de la prueba, que es lo que confirma que llegó.
 *
 * El contenido viaja cifrado de punta a punta en Web Push (el servidor de push
 * no lo lee); esto es para la pantalla del móvil, no para el camino.
 */
export function cargaDelAviso(carga: CargaDelAviso, ocultar: boolean): CargaDelAviso {
  if (!ocultar) return carga
  return {
    ...AVISO_SIN_CONTENIDO,
    url: carga.url,
    ...(carga.prueba ? { prueba: carga.prueba } : {}),
  }
}

// ─── El aviso de un evento ────────────────────────────────────────────────────

/**
 * Cuánto tiempo después de su hora sigue valiendo un aviso que no salió.
 *
 * El cron corre cada cinco minutos, pero **ningún disparador es exacto**: uno
 * puede retrasarse o saltarse una vuelta. Con un margen de quince minutos, un
 * aviso que llegó tarde sale igual; con más, «en 30 minutos» acabaría diciéndose
 * cuando faltan dos, que es peor que no decirlo. Y nunca sale un aviso de algo que
 * ya ha empezado.
 */
export const MARGEN_DEL_AVISO_MS = 15 * 60 * 1000

/** Un evento con aviso, con lo justo que hace falta para decidir si toca avisar. */
export interface EventoConAviso {
  id: string
  title: string
  start_at: string
  remind_before_minutes: number
}

/** El instante en que hay que avisar de un evento: su hora menos la antelación. */
export function momentoDelAvisoDeEvento(startAt: string, antelacionMinutos: number): Date {
  return new Date(new Date(startAt).getTime() - antelacionMinutos * 60_000)
}

/**
 * Los avisos que toca mandar **ahora**: los que ya han llegado a su momento, no
 * llevan más de `MARGEN_DEL_AVISO_MS` de retraso y son de algo que aún no ha
 * empezado. Devuelve también el momento (`fireAt`), que es lo que identifica el
 * aviso en la tabla de los ya mandados.
 */
export function avisosDeEventoPendientes<E extends EventoConAviso>(
  eventos: E[],
  ahora: Date,
  margenMs = MARGEN_DEL_AVISO_MS,
): { evento: E; fireAt: string }[] {
  const t = ahora.getTime()
  return eventos.flatMap(evento => {
    const empieza = new Date(evento.start_at).getTime()
    if (Number.isNaN(empieza) || empieza <= t) return []
    const fire = momentoDelAvisoDeEvento(evento.start_at, evento.remind_before_minutes).getTime()
    return fire <= t && t - fire < margenMs ? [{ evento, fireAt: new Date(fire).toISOString() }] : []
  })
}

/** «En 30 minutos», «En una hora», «Mañana»: cuánto falta, dicho como se diría. */
function cuantoFalta(antelacionMinutos: number): string {
  if (antelacionMinutos >= 1440) return 'Mañana'
  if (antelacionMinutos === 60) return 'En una hora'
  return `En ${antelacionMinutos} minutos`
}

/**
 * El texto del aviso de un evento: el título es lo que es, el cuerpo dice cuándo.
 * «Dentista» / «En 30 minutos, a las 10:30.». Como el resumen de las siete, nombra
 * el plan y por tanto se lee en la pantalla de bloqueo: es lo que se aceptó al
 * hacer el resumen, y aquí no hay otra manera de avisar de *qué*.
 */
export function avisoDeEvento(
  evento: EventoConAviso,
  timeZone: string,
): { title: string; body: string } {
  const hora = horaDelPlan(evento.start_at, timeZone)
  const cuando = cuantoFalta(evento.remind_before_minutes)
  return {
    title: evento.title.trim() || 'Un plan',
    body: hora ? `${cuando}, a las ${hora}.` : `${cuando}.`,
  }
}
