import { CUMPLE_COLOR, FAMILY_COLOR, PERSON_COLORS } from './constants'
import type { Child, EventKind, FamilyMember } from '@/types'

/** Color de un miembro por su sitio en la familia, cuando no ha elegido ninguno. */
export function defaultMemberColor(index: number): string {
  return PERSON_COLORS[(index < 0 ? 0 : index) % PERSON_COLORS.length].value
}

/**
 * Color de un adulto: el que ha elegido, o el que le toca por posición. El
 * segundo caso es el de los miembros de siempre, que no tenían color propio, y
 * el de quien acaba de entrar en la familia. Vive aquí para que sea el mismo en
 * Ajustes, el calendario y los documentos.
 *
 * Los colores que ya tiene alguien no se vuelven a repartir. Sin esto, el
 * primer adulto y un hijo que hubiera elegido el primer color de la paleta
 * salían idénticos, y entonces el color deja de decir de quién es cada cosa,
 * que es lo único para lo que está.
 */
export function memberColor(members: FamilyMember[], memberId: string, kids: Child[] = []): string {
  const i = members.findIndex(m => m.id === memberId)
  const propio = members[i]?.color
  if (propio) return propio

  const ocupados = new Set<string>([
    // El amarillo de "toda la familia" cuenta como pillado. Desde que ningún
    // color de persona es exactamente ese amarillo esto no puede pasar, pero se
    // queda como red de seguridad: un adulto con ese color se confundiría con lo
    // que no es de nadie en particular. El que más se le acercaba, "Mostaza
    // oscura", salió de la paleta el 24-08-2026; el más cercano ahora es Cuero,
    // a ΔE00 37.
    FAMILY_COLOR,
    ...kids.map(k => k.color),
    ...members.flatMap(m => (m.color ? [m.color] : [])),
  ])
  const libres = PERSON_COLORS.filter(c => !ocupados.has(c.value))
  // Si hay más gente que colores, alguno se repite: no hay nada mejor que hacer.
  const paleta = libres.length > 0 ? libres : PERSON_COLORS

  return paleta[(i < 0 ? 0 : i) % paleta.length].value
}

/**
 * Una opción del selector "asignar a". Un evento o documento pertenece a toda
 * la familia (los dos ids a null), a un miembro adulto o a un hijo; nunca a los
 * dos a la vez, cosa que la base de datos también impide.
 */
export interface Assignee {
  key: string
  name: string
  color: string
  child_id: string | null
  member_id: string | null
}

const FAMILY_ASSIGNEE: Assignee = {
  key: 'familia',
  name: 'Familia',
  color: FAMILY_COLOR,
  child_id: null,
  member_id: null,
}

/**
 * Las personas sin cuenta, separadas por lo que son. La tabla es la misma —se
 * asignan igual, por `child_id`— pero en Ajustes van en bloques distintos y en
 * el selector los adultos van juntos, con cuenta o sin ella.
 */
export function splitPeople(kids: Child[]): { adultos: Child[]; hijos: Child[] } {
  return {
    adultos: kids.filter(k => k.kind === 'adulto'),
    hijos:   kids.filter(k => k.kind === 'hijo'),
  }
}

function kidAssignee(c: Child): Assignee {
  return { key: `c:${c.id}`, name: c.name, color: c.color, child_id: c.id, member_id: null }
}

/**
 * Las opciones en el orden en que se ofrecen: familia, adultos, hijos. Los
 * adultos sin cuenta van con los otros adultos y no al final con los hijos: a
 * la hora de asignar algo da igual quién entra en la app.
 */
export function buildAssignees(members: FamilyMember[], kids: Child[], familia: string = FAMILY_ASSIGNEE.name): Assignee[] {
  const { adultos, hijos } = splitPeople(kids)
  return [
    { ...FAMILY_ASSIGNEE, name: familia },
    ...members.map(m => ({
      key: `m:${m.id}`,
      name: m.display_name,
      color: memberColor(members, m.id, kids),
      child_id: null,
      member_id: m.id,
    })),
    ...adultos.map(kidAssignee),
    ...hijos.map(kidAssignee),
  ]
}

/** Quién tiene asignado algo, o null si es de toda la familia. */
export function resolveAssignee(
  entidad: { child_id: string | null; member_id: string | null },
  members: FamilyMember[],
  kids: Child[],
): Assignee | null {
  if (entidad.member_id) {
    const m = members.find(x => x.id === entidad.member_id)
    return m
      ? { key: `m:${m.id}`, name: m.display_name, color: memberColor(members, m.id, kids), child_id: null, member_id: m.id }
      : null
  }
  if (entidad.child_id) {
    const c = kids.find(x => x.id === entidad.child_id)
    return c
      ? { key: `c:${c.id}`, name: c.name, color: c.color, child_id: c.id, member_id: null }
      : null
  }
  return null
}

/**
 * El color con el que se pinta un evento: el suyo si lo tiene, si no el de
 * quien lo lleve, y si no hay nadie el de la familia. Vive aquí y no en cada
 * pantalla porque el amarillo de "esto es de todos" tiene que ser el mismo en
 * el calendario, en la agenda y en Inicio; cuando estaba copiado en cada sitio,
 * Inicio se quedó sin él y los eventos de la familia salían sin marca.
 */
export function eventColor(
  evento: { kind?: EventKind; color: string | null; child_id: string | null; member_id: string | null },
  members: FamilyMember[],
  kids: Child[],
): string {
  // Un cumpleaños de fuera manda sobre todo lo demás: no es de nadie de la casa
  // y por eso no puede llevar el color de una persona ni el de la familia. Va
  // aquí y no en cada pantalla por lo mismo que el amarillo de la familia: la
  // rejilla, la agenda y el eje de horas lo pintan cada uno por su lado, y
  // cuando esta regla estaba repetida a Inicio se le olvidó una.
  if (evento.kind === 'cumple') return CUMPLE_COLOR
  if (evento.color) return evento.color
  return resolveAssignee(evento, members, kids)?.color ?? FAMILY_COLOR
}

/**
 * **De qué color va la etiqueta de un plan, y si hace falta una marca aparte con el suyo** (27-12-2026).
 *
 * La etiqueta dice **de quién** es, así que su color es el de la persona y no cambia de un plan a otro: antes se
 * pintaba con `eventColor`, y un plan de Cris con color propio sacaba a «Cris» en otro tono. **Lo que no es de nadie
 * dice «Familia» sobre un fondo neutro** (`etiqueta: null`), el mismo en todos: el amarillo, el verde o el melocotón
 * de cada plan de la casa hacían de «Familia» tres etiquetas distintas.
 *
 * El color propio del plan no se pierde: va en `marca`, un punto aparte junto al título, **solo cuando dice algo** que
 * la etiqueta no dice ya —un plan de la familia con su color, o uno de una persona con un color que no es el suyo—.
 * Con el color de la persona sería el mismo color dos veces.
 */
export function coloresDelPlan(
  evento: { kind?: EventKind; color: string | null; child_id: string | null; member_id: string | null },
  members: FamilyMember[],
  kids: Child[],
): { etiqueta: string | null; marca: string | null } {
  const persona = resolveAssignee(evento, members, kids)
  const delPlan = eventColor(evento, members, kids)
  const etiqueta = persona?.color ?? null
  return { etiqueta, marca: delPlan.toLowerCase() === etiqueta?.toLowerCase() ? null : delPlan }
}

/**
 * Con qué color se escribe encima de un color de persona.
 *
 * Iba en blanco a pelo, y encima de la mitad de la paleta no se leía: el
 * amarillo de "toda la familia" daba 1,67:1 cuando el mínimo de WCAG para texto
 * pequeño es 4,5:1. La paleta va en dos bandas de claridad a propósito —hace
 * falta para que se distingan— y por eso el blanco no puede valer para todas:
 * los ocho de adulto son oscuros y los seis de niño, claros.
 *
 * Se elige el que más contraste dé, no el que toque por una regla fija, porque
 * el color puede venir de la base de datos y ser cualquiera: uno de una paleta
 * anterior, o el de un evento. Con los catorce de ahora, los catorce pasan de
 * 4,5:1.
 */
const BLANCO = '#FFFFFF'
/** El mismo `--color-ink` de `globals.css`, aquí como dato porque viaja en `style`. */
const TINTA = '#252525'

/** Luminancia relativa (WCAG 2.1). `null` si el color no es un hex de seis dígitos. */
function luminancia(hex: string): number | null {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) return null
  const canal = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5)
}

const LUM_TINTA = luminancia(TINTA) as number

export function textColorOn(background: string): string {
  const fondo = luminancia(background)
  // Un color que no sabemos leer se trata como antes: blanco.
  if (fondo === null) return BLANCO
  const contraste = (texto: number) =>
    (Math.max(fondo, texto) + 0.05) / (Math.min(fondo, texto) + 0.05)
  return contraste(1) >= contraste(LUM_TINTA) ? BLANCO : TINTA
}

/**
 * El fondo de una **etiqueta de persona**: su color al 50 %.
 *
 * Ese 50 % es carga estructural y no decoración, y por eso vive aquí con un
 * nombre en vez de repetido como `\`${color}80\`` por media docena de
 * componentes. La paleta va en dos bandas de claridad a propósito, así que
 * mezclada con el fondo **ningún color admite texto blanco** —el peor cae a
 * 1,17:1— y **todos admiten tinta**: el peor caso es Vino sobre el crema del
 * hover, a 5,26:1, por encima del mínimo de 4,5:1. Bajar la mezcla al 30 %
 * rompería esa cuenta en silencio, y subirla dejaría ilegible la tinta.
 *
 * Va en pareja con la clase `.etiqueta-persona` de `globals.css`, que pone la
 * forma y fija el texto en tinta.
 */
export function fondoDePersona(color: string): string {
  return `${color}80`
}

/**
 * El mismo color de persona, **más apagado**: para un evento que ya ha pasado. Es
 * la misma mezcla de `fondoDePersona` con menos peso (25 % y no 50 %), así que se
 * reconoce de quién era y no compite con lo que aún está por venir. Solo aclara
 * el fondo, y la tinta encima sale ganando contraste: no hace falta volver a
 * medir nada de lo que se midió para el 50 %.
 */
export function fondoDePersonaApagado(color: string): string {
  return `${color}40`
}

/**
 * Las personas —y «Familia»— que tienen alguna tarea, en el orden en que se
 * ofrecen al asignar. Es lo que se puede filtrar: ofrecer a alguien sin ninguna
 * tarea sería un botón que siempre contesta «nada».
 */
export function assigneesConTareas(
  tareas: { child_id: string | null; member_id: string | null }[],
  members: FamilyMember[],
  kids: Child[],
  familia?: string,
): Assignee[] {
  const claves = new Set(tareas.map(assigneeKeyOf))
  return buildAssignees(members, kids, familia).filter(a => claves.has(a.key))
}

/** La opción que corresponde al estado actual de un draft. */
export function assigneeKeyOf(entidad: { child_id: string | null; member_id: string | null }): string {
  if (entidad.member_id) return `m:${entidad.member_id}`
  if (entidad.child_id) return `c:${entidad.child_id}`
  return 'familia'
}
