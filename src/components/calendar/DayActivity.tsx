import { eventColor, resolveAssignee } from '@/lib/assignees'
import { FAMILY_COLOR } from '@/lib/constants'
import { eventoYaPasado, isPlan } from '@/lib/events'
import { calendario as es } from '@/lib/i18n/es/calendario'
import type { Diccionario } from '@/lib/i18n'
import type { Child, Event, EventKind, FamilyMember, Task } from '@/types'

/**
 * El indicador mínimo de qué hay un día. Lo comparten la tira de siete días y
 * las celdas del mes, que son las dos vistas que solo sirven para navegar: ahí
 * la pregunta es "¿pasa algo este día?" y el detalle vive en la agenda.
 *
 * Los puntos van siempre en `aria-hidden` y el recuento en palabras viaja en la
 * etiqueta del botón del día. El color dice de quién es, pero nunca es la única
 * forma de saber que el día tiene algo.
 */

/**
 * Cuántas marcas se pintan, como mucho.
 *
 * Tres, sin "+n" detrás: hay una marca por persona y en una casa de cuatro
 * ya dicen casi siempre quién tiene algo, y un "+n" a 9 px haría que cada fila
 * de puntos midiera distinto. Cuántas cosas hay lo dice la etiqueta del botón
 * del día y el panel de debajo.
 */
const MAX_MARCAS = 3

/** Una marca del día: de quién es y si es un plan o una tarea. */
export interface Marca {
  color: string
  tarea: boolean
  /**
   * Que **todo** lo que esta marca representa ya ha pasado. Una marca es por persona
   * y clase, así que si María tiene un plan que acabó y otro que falta, sigue
   * contando lo que falta y no se apaga. Una tarea nunca: no «pasa», se hace.
   */
  pasado: boolean
}

/**
 * Quién tiene algo un día: primero los planes y después las tareas que vencen
 * ese día, **una marca por persona y clase**. El color dice de quién es y la
 * forma la clase: los planes son un círculo y las tareas una casilla vacía (en
 * una celda de 52 px el color solo no basta).
 *
 * Las **ausencias** —vacaciones y descansos— se quedan fuera a propósito: ya las
 * dicen el tinte del día y el bloque de "Vacaciones y descansos".
 */
export function marcasDelDia(
  events: Event[],
  tasks: Task[],
  members: FamilyMember[],
  kids: Child[],
  ahora: Date = new Date(),
): Marca[] {
  const todas: Marca[] = [
    // Los festivos tampoco cuentan como punto: no son de nadie y ya los marca la
    // trama de la celda.
    ...events.filter(isPlan).map(e => ({ color: eventColor(e, members, kids), tarea: false, pasado: eventoYaPasado(e, ahora) })),
    // La tarea se pinta con el color de quien la lleva o, si no, el de la familia
    // (la misma cadena que `eventColor`).
    ...tasks.map(t => ({ color: resolveAssignee(t, members, kids)?.color ?? FAMILY_COLOR, tarea: true, pasado: false })),
  ]
  // Una marca por persona y clase; y solo está «pasada» si todo lo que junta lo
  // está: un plan que aún falta la mantiene viva aunque otro ya haya acabado.
  const porClave = new Map<string, Marca>()
  for (const m of todas) {
    const clave = `${m.tarea ? 't' : 'p'}${m.color}`
    const previa = porClave.get(clave)
    porClave.set(clave, previa ? { ...previa, pasado: previa.pasado && m.pasado } : m)
  }
  return [...porClave.values()]
}

/**
 * Las marcas que caben, **con sitio guardado para las tareas** (27-12-2026). Se cortaba
 * por las tres primeras y los planes iban delante, así que un día con tres planes de
 * tres personas y una tarea pendiente no enseñaba la tarea: lo que hay que hacer
 * desaparecía justo en el día más cargado. Ahora, si hay tareas, una marca es suya.
 */
export function marcasVisibles(marcas: Marca[], max: number = MAX_MARCAS): Marca[] {
  const planes = marcas.filter(m => !m.tarea)
  const tareas = marcas.filter(m => m.tarea)
  const paraTareas = Math.min(tareas.length, Math.max(1, max - planes.length))
  return [...planes.slice(0, max - paraTareas), ...tareas.slice(0, paraTareas)]
}

/**
 * Lo que hay un día, en palabras, para la etiqueta accesible del día.
 *
 * Separa planes de tareas en vez de sumarlos: "2 planes, 1 tarea" dice más que
 * "3 cosas", y son dos clases distintas —una pasa, la otra se hace—.
 */
export function resumenDelDia({ planes, tareas, vacaciones, descansos, familia }: {
  planes: number
  tareas: number
  /**
   * Cuántas personas están de vacaciones ese día **que la franja de la casa no
   * cuente ya**. Con la casa entera fuera, sus adultos con cuenta se dicen una
   * vez en `familia` y no vuelven aquí; quien no tiene cuenta —la abuela, un
   * hijo— nunca entró en esa cuenta y sí.
   */
  vacaciones: number
  /** Lo mismo, para quien descansa. */
  descansos: number
  /**
   * El tipo de ausencia cuando **no queda nadie**: todos los adultos con cuenta
   * fuera y por lo mismo. Lo decide `familyAbsenceKind`.
   */
  familia?: EventKind | null
}, t: Diccionario['calendario'] = es): string {
  const partes: string[] = []
  if (planes > 0) partes.push(t.resumen.planes(planes))
  if (tareas > 0) partes.push(t.tareas(tareas))
  if (familia) {
    // Sin nadie en casa se dice una vez y en palabras, no contando cabezas.
    partes.push(familia === 'vacaciones' ? t.resumen.familiaDeVacaciones : t.resumen.familiaDescansando)
  }
  // Después, quien está fuera aparte de la casa ("1 más" si ya se dijo la casa).
  // Se dicen con número porque el tinte no dice cuántos.
  const mas = Boolean(familia)
  if (vacaciones > 0) partes.push(t.resumen.deVacaciones(vacaciones, mas))
  if (descansos > 0) partes.push(t.resumen.descansando(descansos, mas))
  return partes.length > 0 ? partes.join(', ') : t.resumen.sinPlanes
}

export function DayActivity({ marcas }: { marcas: Marca[] }) {
  // El hueco se reserva aunque no haya nada: si no, los días con algo quedan
  // más altos que los demás y la tira se descuadra fila a fila.
  if (marcas.length === 0) return <span className="block h-3.5" aria-hidden />

  /**
   * Tres marcas de 9 px y ninguna cuenta detrás: son 33 px de los ~52 de la
   * celda a 390 px. Eran de 7 (y las de días pasados al 40 %) hasta el 24-12-2026: con el tiempo
   * debajo, en color y con la temperatura en negrita, los puntos —que son lo que dice qué hay ese
   * día— quedaban en segundo plano. El anillo se queda, y no por adorno: los colores de persona
   * están en L* 71-88 y sin él un punto champán sobre blanco no se ve.
   *
   * **La tarea es una casilla vacía** (27-12-2026), como la de marcar cada tarea: 11 px, borde de
   * 1,5 px en tinta, **interior blanco** y el color de la persona en un cuadradito de 4 px dentro. Fue
   * un cuadrado de 9 px relleno del color: con el borde en tinta, a ese tamaño seguía leyéndose como
   * un punto más, porque lo que el ojo ve primero es la mancha de color y no las esquinas. El hueco
   * blanco es lo que la hace casilla, y eso no depende del color: en gris se distingue igual.
   */
  return (
    <span className="flex h-3.5 items-center justify-center gap-[3px]" aria-hidden>
      {marcasVisibles(marcas).map((marca, i) => (
        marca.tarea ? (
          <span
            key={i}
            data-marca="tarea"
            className={`flex h-[11px] w-[11px] flex-shrink-0 items-center justify-center rounded-[2.5px] border-[1.5px] border-ink/80 bg-white ${marca.pasado ? 'opacity-55' : ''}`}
          >
            <span className="h-1 w-1 rounded-[1px]" style={{ backgroundColor: marca.color }} />
          </span>
        ) : (
          <span
            key={i}
            data-marca="plan"
            className={`h-[9px] w-[9px] flex-shrink-0 rounded-full ring-1 ring-ink/20 ${marca.pasado ? 'opacity-55' : ''}`}
            style={{ backgroundColor: marca.color }}
          />
        )
      ))}
    </span>
  )
}
