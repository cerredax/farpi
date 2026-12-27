import { calendario as es } from '@/lib/i18n/es/calendario'
import type { Diccionario } from '@/lib/i18n'
import type { EventKind } from '@/types'

/**
 * Lo que hay un día, contado: **«● 2» planes y «□ 2» tareas pendientes** (27-12-2026). Lo comparten la rejilla
 * del mes en el móvil y la semana de Inicio, las dos vistas que solo sirven para ir a un día.
 *
 * Fueron hasta tres puntos de colores, **uno por persona**: dos citas de Cris eran un punto, y un día con
 * cinco planes de tres personas se veía igual que uno con tres. El color decía de quién era, pero no cuánto,
 * y «cuánto hay» es lo que se pregunta mirando el mes. Ahora se cuenta cada plan y cada tarea, y el color de
 * cada persona se queda para lo que sí dice quién: las franjas de ausencia y las etiquetas del detalle.
 *
 * **En tinta y no en color**: un recuento tiene que leerse sobre el salmón de hoy, sobre el blanco y sobre
 * cualquier día, y los colores de persona están en L* 71-88. El cuadrado de las tareas es **pequeño, hueco y
 * sin botón**, con el número al lado: la casilla de marcar una tarea mide 20 px, tiene esquinas redondeadas y
 * nunca va acompañada de una cifra. Va en `aria-hidden`: los recuentos en palabras viajan en la etiqueta del
 * botón del día (`resumenDelDia`).
 */

/** Por encima de nueve se escribe «9+»: a 320 px la celda mide 44 y «● 12 □ 10» no cabe. El número exacto va en palabras. */
const TOPE_A_LA_VISTA = 9

function cifra(n: number): string {
  return n > TOPE_A_LA_VISTA ? `${TOPE_A_LA_VISTA}+` : String(n)
}

export function DayActivity({ planes, tareas }: { planes: number; tareas: number }) {
  // El hueco se reserva aunque no haya nada: si no, los días con algo quedan más altos que los demás y la
  // semana se descuadra.
  return (
    <span data-recuentos className="flex h-3.5 items-center justify-center gap-1.5 text-[11px] font-extrabold leading-none tabular-nums text-ink" aria-hidden>
      {planes > 0 && (
        <span data-recuento="planes" className="flex items-center gap-0.5">
          <span className="h-[7px] w-[7px] flex-shrink-0 rounded-full bg-current" />
          {cifra(planes)}
        </span>
      )}
      {tareas > 0 && (
        <span data-recuento="tareas" className="flex items-center gap-0.5">
          <span className="h-2 w-2 flex-shrink-0 rounded-[1.5px] border-[1.5px] border-current" />
          {cifra(tareas)}
        </span>
      )}
    </span>
  )
}

/** Quién falta un día, con su nombre y el motivo. */
export interface Ausente {
  nombre: string
  kind: 'vacaciones' | 'descanso'
}

/**
 * Lo que hay un día, en palabras, para la etiqueta accesible del día: «2 planes, 2 tareas, Carlos de
 * vacaciones, María descansa».
 *
 * Separa planes de tareas en vez de sumarlos: son dos clases distintas, una pasa y la otra se hace. Quien
 * falta se dice **con su nombre** (27-12-2026): «1 de vacaciones» obligaba a abrir el día para saber quién.
 */
export function resumenDelDia({ planes, tareas, ausentes, familia }: {
  planes: number
  tareas: number
  /**
   * Quién falta ese día **que la franja de la casa no diga ya**. Con la casa entera fuera, sus adultos con
   * cuenta se dicen una vez en `familia` y no vuelven aquí; quien no tiene cuenta (la abuela, un hijo) sí.
   */
  ausentes: Ausente[]
  /** El tipo de ausencia cuando **no queda nadie**: todos los adultos con cuenta fuera y por lo mismo (`familyAbsenceKind`). */
  familia?: EventKind | null
}, t: Diccionario['calendario'] = es): string {
  const partes: string[] = []
  if (planes > 0) partes.push(t.resumen.planes(planes))
  if (tareas > 0) partes.push(t.tareas(tareas))
  if (familia) partes.push(familia === 'vacaciones' ? t.resumen.familiaDeVacaciones : t.resumen.familiaDescansando)
  for (const { nombre, kind } of ausentes) {
    partes.push(kind === 'vacaciones' ? t.resumen.deVacaciones(nombre) : t.resumen.descansa(nombre))
  }
  return partes.length > 0 ? partes.join(', ') : t.resumen.sinPlanes
}
