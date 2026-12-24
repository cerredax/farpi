import type { DocCategory, DocMimeType, MealSlot, QuoteStatus, TaskPriority, TaskRecurrence } from '@/types'

// ─── Documentos ───────────────────────────────────────────────────────────────

/**
 * Las carpetas del cajón de los papeles, en el orden en que se enseñan.
 *
 * `personal` es **identidad** (DNI, pasaporte, libro de familia, títulos); el
 * resto de papeles tienen su carpeta para que «Otros» no sea la mayoría.
 *
 * El icono es un emoji, como en el resto de la app. Ninguno posterior a Unicode
 * 7: en un catálogo fijo, un emoji nuevo es un cuadrado vacío en los móviles
 * viejos (por eso `personal` no lleva 🪪, de Unicode 14). Tampoco 🆔, que se
 * dibuja como un bloque violeta macizo y rompe la paleta. Son texto, así que
 * este archivo lo puede importar también el servidor.
 */
export const DOC_CATEGORIES: { key: DocCategory; label: string; emoji: string }[] = [
  { key: 'salud',    label: 'Salud',    emoji: '🏥' },
  { key: 'colegio',  label: 'Colegio',  emoji: '🎒' },
  { key: 'personal', label: 'Personal', emoji: '👤' },
  { key: 'vivienda', label: 'Vivienda', emoji: '🏠' },
  { key: 'vehiculo', label: 'Vehículo', emoji: '🚗' },
  { key: 'seguros',  label: 'Seguros',  emoji: '🛡️' },
  { key: 'finanzas', label: 'Finanzas', emoji: '💶' },
  { key: 'facturas', label: 'Facturas', emoji: '🧾' },
  { key: 'mascotas', label: 'Mascotas', emoji: '🐾' },
  { key: 'viajes',   label: 'Viajes',   emoji: '✈️' },
  { key: 'otros',    label: 'Otros',    emoji: '📄' },
]

/** La misma lista indexada por clave, para pintar una categoría suelta. */
export const DOC_CATEGORY: Record<DocCategory, { label: string; emoji: string }> =
  Object.fromEntries(
    DOC_CATEGORIES.map(({ key, label, emoji }) => [key, { label, emoji }])
  ) as Record<DocCategory, { label: string; emoji: string }>

export const VALID_MIME_TYPES: DocMimeType[] = ['application/pdf', 'image/jpeg', 'image/png']

/**
 * La extensión que le toca a cada tipo, para nombrar el archivo cuando se sirve:
 * en la base solo está el nombre del documento, y sin extensión ningún visor lo
 * abre. El tipo lo dice el proveedor al subir, no el navegador.
 */
export const EXTENSION_POR_MIME: Record<DocMimeType, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
}

export const MAX_DOC_SIZE = 20 * 1024 * 1024 // 20 MB

/**
 * Color que representa "toda la familia" (eventos y documentos sin hijo
 * asignado). Es un valor de datos: viaja en atributos `style`, no en clases.
 * Coincide a propósito con el token `sand`: hay que moverlo a mano cuando ese
 * token cambie, y nada avisa.
 */
export const FAMILY_COLOR = '#E9C46A'

/**
 * Color de un cumpleaños de fuera de casa (`kind = 'cumple'`).
 *
 * Tiene el suyo porque **no es de nadie**: ni un color de persona (significa
 * "lo lleva tal") ni `FAMILY_COLOR` (de la casa entera). El lila no está en
 * `PERSON_COLORS` ni se puede elegir, así que nunca se confunde con una persona
 * (el más cercano es Ciruela, mucho más oscuro). Viaja en `style`, no en clases.
 */
export const CUMPLE_COLOR = '#A88BC4'

/**
 * Colores de las personas de la familia, en dos grupos por **claridad**: ocho de
 * adulto en L* 30-45 y seis de niño en L* 71-88. El nombre es la etiqueta
 * accesible de cada botón del selector.
 *
 * La franja L* 52-62 se esquiva a propósito: ahí ni el blanco ni la tinta llegan
 * a 4,5:1 encima del color. De la separación sale el reparto de texto de
 * `textColorOn` en `assignees.ts`: los ocho de adulto llevan blanco (el peor,
 * Ladrillo, 5,42:1) y los seis de niño llevan tinta (el peor, Canela clara,
 * 6,92:1).
 *
 * Ninguno es `FAMILY_COLOR` ni el verde de la app (el adulto más cercano al
 * amarillo es Cuero, a ΔE00 37). Once de las noventa y una parejas quedan por
 * debajo de ΔE00 15: la más cercana es Calabaza clara con Canela clara (5,71);
 * entre adultos, Azul con Pizarra (7,40) y Vino con Granate (7,71).
 *
 * El orden es el de los grupos: `defaultMemberColor` reparte por posición, así
 * que a los primeros adultos les tocan los tonos oscuros.
 *
 * Quitar un color de aquí **no toca lo guardado**: `memberColor` devuelve el que
 * la persona tenga, sea de la lista o no, y `ColorPicker` simplemente no lo marca
 * (pasa con el `#FBC4DC` de Cris en los datos de demo).
 */
export const PERSON_COLORS: { value: string; label: string }[] = [
  // Adultos
  { value: '#A8503A', label: 'Ladrillo' },
  { value: '#7E5522', label: 'Cuero' },
  { value: '#7A2E2E', label: 'Vino' },
  { value: '#4A6C8C', label: 'Azul' },
  { value: '#3D5C42', label: 'Verde bosque' },
  { value: '#8A3D4A', label: 'Granate' },
  { value: '#536270', label: 'Pizarra' },
  { value: '#6B3F6D', label: 'Ciruela' },
  // Hijos
  { value: '#F7B8CE', label: 'Rosa chicle' },
  { value: '#FFAFA0', label: 'Coral claro' },
  { value: '#F5D9A8', label: 'Champán dorado' },
  { value: '#F9BE94', label: 'Melocotón' },
  { value: '#F2A65A', label: 'Calabaza clara' },
  { value: '#D9A46C', label: 'Canela clara' },
]

// ─── Comidas ──────────────────────────────────────────────────────────────────

export const MEAL_SLOTS: { key: MealSlot; label: string; emoji: string; order: number }[] = [
  { key: 'breakfast', label: 'Desayuno', emoji: '☀️',  order: 0 },
  { key: 'lunch',     label: 'Comida',   emoji: '🍽️', order: 1 },
  { key: 'school',    label: 'Comedor',  emoji: '🎒',  order: 2 },
  { key: 'snack',     label: 'Merienda', emoji: '🍎',  order: 3 },
  { key: 'dinner',    label: 'Cena',     emoji: '🌙',  order: 4 },
]

/**
 * Las franjas que se apuntan por platos —primero, segundo y postre— y no con un
 * plato solo. Desayuno y merienda, nunca: serían huecos que pedir cada día.
 */
export const MEAL_SLOTS_CON_PLATOS: MealSlot[] = ['lunch', 'school']

/** Acceso por clave a la franja horaria, para no recorrer `MEAL_SLOTS` en cada render. */
export const MEAL_SLOT_META = Object.fromEntries(
  MEAL_SLOTS.map(s => [s.key, { label: s.label, emoji: s.emoji, order: s.order }])
) as Record<MealSlot, { label: string; emoji: string; order: number }>

// ─── Tareas ───────────────────────────────────────────────────────────────────

/** El orden de los botones del sheet. Los nombres, en `comun.recurrencias`. */
export const TASK_RECURRENCES: { value: TaskRecurrence }[] = [
  { value: 'none' },
  { value: 'daily' },
  { value: 'weekly' },
  { value: 'monthly' },
]

/**
 * El orden manda dos veces: es el de los botones del sheet y el peso con el que
 * `selectors.ts` ordena las tareas a igual fecha.
 *
 * Sin color a propósito: en Farpi el color dice **de quién es algo** y la
 * prioridad es un grado. La señal está en la banda al borde de la tarjeta
 * (`PRIORITY_BORDER` en `TaskItem`). Los nombres, en `comun.prioridades`.
 */
export const TASK_PRIORITIES: { value: TaskPriority }[] = [
  { value: 'high' },
  { value: 'medium' },
  { value: 'low' },
]

/**
 * A partir de esta cantidad de ítems aparece el buscador. Lo comparten el de
 * una lista y el que cruza todas.
 */
export const MINIMO_PARA_BUSCAR = 3

/**
 * A partir de cuántas tareas en un mismo día el calendario las pliega bajo una
 * línea de resumen. Lo vencido se arrastra a hoy, así que hoy acumula lo que se
 * quedó atrás. Plegar no es esconder: el resumen dice cuántas hay y cuántas van
 * tarde, y se abre de un toque.
 */
export const TAREAS_PARA_PLEGAR = 3

/**
 * Cuántas unidades como mucho de un ítem de la lista (el `check` de la base): sin
 * tope, un dedo apoyado en el botón de más deja un número absurdo.
 */
export const MAX_UNIDADES = 99

// ─── Agenda por horas ─────────────────────────────────────────────────────────

/**
 * Cuánto dura, a efectos de dibujo, un evento sin hora de fin (el formulario la
 * acepta vacía, pero un bloque sin duración no se puede pintar), en minutos.
 */
export const DURACION_SIN_HORA_FIN = 45

/**
 * Alto mínimo del eje de horas, en horas: el eje se recorta a las horas que
 * tienen algo, y por debajo de seis parece un recorte y no un día.
 */
export const HORAS_MINIMAS_AGENDA = 6

/**
 * Cuántos platos ya cocinados se ofrecen al planificar una comida: aquí el
 * bloque es un catálogo buscable, no las 5 sugerencias sueltas de otros formularios.
 */
export const PLATOS_SUGERIDOS = 30

/**
 * Cuántos platos lista el desplegable «Los que más repetís» **antes de teclear nada**. Salían como chips (hasta 30 en un
 * recuadro con scroll, y luego 6) y no gustaba verlos varios a la vista (24-12-2026): ahora van en un desplegable de una
 * línea, que aguanta una lista más larga sin ocupar sitio. En cuanto se teclea, vuelven los chips del catálogo buscable
 * de `PLATOS_SUGERIDOS`.
 */
export const PLATOS_MAS_REPETIDOS = 20

/**
 * Con cuántos días de antelación se avisa de que un documento caduca. Lo
 * comparten la tarjeta del documento y el recordatorio del cron, para que
 * "caduca pronto" signifique lo mismo en pantalla y en el aviso.
 */
export const DIAS_AVISO_CADUCIDAD = 30

/**
 * Cuánto vale una invitación a la familia, en días.
 *
 * **Este número está también en la base**, dentro de `accept_family_invite`
 * (`interval '30 days'`), y ahí es donde manda. Aquí está para que Ajustes diga
 * «caducada» en vez de «pendiente»; si cambia uno, cambia el otro.
 */
export const DIAS_VALIDEZ_INVITACION = 30

/**
 * Con cuánta antelación asoma un cumpleaños en Inicio. El aviso de las siete no
 * usa esta ventana: ahí solo se felicita el mismo día.
 */
export const DIAS_AVISO_CUMPLE = 14

/**
 * Cuánto abarca la pantalla de Cumpleaños: un año **menos un día**. Los de fuera
 * de casa son eventos (una fila por año): con 365 quien cumple hoy saldría dos
 * veces; con 364 no se pierde ninguno y no se repite nadie.
 */
export const DIAS_LISTA_CUMPLES = 364

/**
 * Cuántos años por delante se apunta un cumpleaños de fuera de casa: la serie
 * anual se materializa (una fila por año, como los festivos) y hay que elegir un
 * final sin preguntárselo a nadie.
 */
export const ANOS_DE_CUMPLE = 20

/**
 * Con cuánta antelación se puede pedir el aviso de un evento, en minutos. Cuatro
 * y no un campo libre. El servidor las repite en un `check` de la base.
 */
export const ANTELACIONES_DE_AVISO = [
  { minutos: 15 },
  { minutos: 30 },
  { minutos: 60 },
  { minutos: 1440 },
] as const

// ─── Finanzas ────────────────────────────────────────────────────────────────

/**
 * En qué anda cada presupuesto pedido. El orden es el del ciclo: se pide, y
 * luego se acepta o se descarta. Los nombres, en `comun.estadosDePresupuesto`.
 */
export const QUOTE_STATUSES: { value: QuoteStatus }[] = [
  { value: 'pedido' },
  { value: 'aceptado' },
  { value: 'descartado' },
]

// ─── Rutas ────────────────────────────────────────────────────────────────────

export const ROUTES = {
  home:      '/home',
  calendar:  '/calendar',
  tasks:     '/tasks',
  lists:     '/lists',
  meals:     '/meals',
  finances:  '/finances',
  notes:     '/notes',
  docs:      '/docs',
  birthdays: '/birthdays',
  settings:  '/settings',
} as const

// ─── Google Play ──────────────────────────────────────────────────────────────

/** La ficha de la app en Google Play. El paquete es el `package_name` de `assetlinks.json`. */
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=farpi.app'

/** Si la app está publicada: la portada ofrece el enlace directo a la ficha. */
export const PLAY_STORE_PUBLICADA = true
