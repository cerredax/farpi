/** Los apuntes del día a día: filtrar por mes, sumar, agrupar, buscar y sugerir. */
import { centsToInput } from '../finanzas'
import { normalizaParaBuscar } from '../text'
import type { Budget, Expense, ExpenseDraft, MovementKind } from '@/types'
import { mesDe } from './meses'

/**
 * Los apuntes de un mes —gastos e ingresos—, de lo más reciente a lo más antiguo.
 * Van mezclados a propósito: la lista contesta «¿qué ha pasado este mes?».
 */
export function apuntesDelMes(expenses: Expense[], mes: string): Expense[] {
  return expenses.filter(e => mesDe(e.date) === mes).sort(porFechaDesc)
}

/**
 * De lo más reciente a lo más antiguo y, dentro del mismo día, lo último apuntado
 * primero. La comparten la lista del mes, la búsqueda y las sugerencias, que tienen
 * que coincidir en cuál es «la última vez».
 */
function porFechaDesc(a: Expense, b: Expense): number {
  return a.date === b.date ? b.created_at.localeCompare(a.created_at) : b.date.localeCompare(a.date)
}

/** Solo lo que sale. Lo que miran las partidas y el reparto. */
export function soloGastos(apuntes: Expense[]): Expense[] {
  return apuntes.filter(a => a.kind === 'gasto')
}

/** Solo lo que entra sin ser fijo: una devolución, un trabajo suelto. */
export function soloIngresos(apuntes: Expense[]): Expense[] {
  return apuntes.filter(a => a.kind === 'ingreso')
}

/** Suma de importes. Todos son positivos: el signo lo pone quien los agrupa. */
export function sumaDe(expenses: Expense[]): number {
  return expenses.reduce((total, e) => total + e.amount_cents, 0)
}

/** Un concepto que se apunta una y otra vez, con lo que suma. */
export interface ConceptoRepetido {
  /** El texto tal y como se escribió la última vez. */
  texto: string
  veces: number
  total: number
  /** Lo que cuesta de media cada vez. Al céntimo. */
  media: number
}

/**
 * Lo que más se repite en el día a día, por lo que **suma**: «Compra semanal, 34
 * veces, 1.204,50 €, 35,40 € de media».
 *
 * Primo de `descripcionesFrecuentes`: aquella ordena por veces (ahorrar tecleo) y
 * esta por dinero (en qué se va sin darse cuenta). Solo gastos y solo lo que se
 * repite (dos veces o más). Agrupa por texto normalizado, como el buscador.
 */
export function conceptosRepetidos(
  expenses: Expense[],
  año: string,
  tope = 6,
): ConceptoRepetido[] {
  const vistos = new Map<string, { texto: string; veces: number; total: number; ultimo: Expense }>()

  for (const apunte of soloGastos(expenses)) {
    if (apunte.date.slice(0, 4) !== año) continue
    const texto = apunte.description?.trim()
    if (!texto) continue
    const clave = normalizaParaBuscar(texto)
    const visto = vistos.get(clave)
    if (!visto) {
      vistos.set(clave, { texto, veces: 1, total: apunte.amount_cents, ultimo: apunte })
    } else {
      visto.veces += 1
      visto.total += apunte.amount_cents
      // El texto que se enseña es el de la última vez, como en `descripcionesFrecuentes`.
      if (porFechaDesc(apunte, visto.ultimo) < 0) {
        visto.ultimo = apunte
        visto.texto = texto
      }
    }
  }

  return [...vistos.values()]
    .filter(v => v.veces > 1)
    .sort((a, b) => b.total - a.total)
    .slice(0, tope)
    .map(v => ({
      texto: v.texto,
      veces: v.veces,
      total: v.total,
      media: Math.round(v.total / v.veces),
    }))
}

/**
 * Un puñado de apuntes que van juntos —los de un día, los de un mes— con lo que se
 * fue y lo que entró. Las cifras van separadas y no restadas: una devolución de 40 €
 * y una compra de 40 € no son un día en que no pasó nada.
 */
export interface GrupoDeApuntes {
  /** `YYYY-MM-DD` agrupando por día, `YYYY-MM` agrupando por mes. */
  clave: string
  apuntes: Expense[]
  gastado: number
  ingresado: number
}

function agrupaApuntes(apuntes: Expense[], claveDe: (apunte: Expense) => string): GrupoDeApuntes[] {
  const grupos = new Map<string, GrupoDeApuntes>()
  for (const apunte of apuntes) {
    const clave = claveDe(apunte)
    const grupo = grupos.get(clave) ?? { clave, apuntes: [], gastado: 0, ingresado: 0 }
    grupo.apuntes.push(apunte)
    if (apunte.kind === 'ingreso') grupo.ingresado += apunte.amount_cents
    else grupo.gastado += apunte.amount_cents
    grupos.set(clave, grupo)
  }
  // Por orden de aparición: lo que entra ya viene ordenado y agrupar no es reordenar.
  return [...grupos.values()]
}

/** «El día a día», repartido por días: cada día con su rótulo y la cifra del día. */
export function agrupaApuntesPorDia(apuntes: Expense[]): GrupoDeApuntes[] {
  return agrupaApuntes(apuntes, apunte => apunte.date)
}

/** Lo mismo por meses, que es como se leen los resultados de una búsqueda (cruzan meses). */
export function agrupaApuntesPorMes(apuntes: Expense[]): GrupoDeApuntes[] {
  return agrupaApuntes(apuntes, apunte => mesDe(apunte.date))
}

/**
 * Buscar en los apuntes, **en todos los meses y no solo en el que se mira**.
 *
 * Mira lo que se escribió y la partida de la que sale (unos recuerdan «farmacia» y
 * otros «salud»); no mira el importe ni quién pagó. Sin consulta devuelve la lista
 * vacía y no todo: quien llama pinta el mes normal mientras no haya nada escrito.
 */
export function buscaApuntes(expenses: Expense[], budgets: Budget[], query: string): Expense[] {
  const consulta = normalizaParaBuscar(query.trim())
  if (!consulta) return []
  const nombreDePartida = new Map(budgets.map(b => [b.id, b.name]))
  return expenses
    .filter(apunte => {
      const partida = apunte.budget_id ? nombreDePartida.get(apunte.budget_id) ?? '' : ''
      return normalizaParaBuscar(`${apunte.description ?? ''} ${partida}`).includes(consulta)
    })
    .sort(porFechaDesc)
}

/** Algo que ya se apuntó antes, listo para volver a apuntarlo. */
export interface ApunteSugerido {
  /** El texto tal y como se escribió la última vez. */
  texto: string
  /** Y la partida de la que salió esa última vez, que casi siempre es la suya. */
  budgetId: string | null
}

/**
 * Lo que esta casa apunta una y otra vez: «Compra semanal», «Gasolina».
 *
 * Solo lo que se repite (dos veces o más): un cajón donde está todo no ahorra ni un
 * toque. Cada una se lleva la partida de la última vez; no cambia el valor por
 * defecto de un apunte nuevo («Sin partida»), solo la trae quien elige una
 * sugerencia. El texto es el de la última vez y no el de la primera.
 */
export function descripcionesFrecuentes(
  expenses: Expense[],
  kind: MovementKind,
  tope = 6,
): ApunteSugerido[] {
  const vistas = new Map<string, { veces: number; ultimo: Expense }>()

  for (const apunte of expenses) {
    if (apunte.kind !== kind) continue
    const texto = apunte.description?.trim()
    if (!texto) continue
    const clave = normalizaParaBuscar(texto)
    const visto = vistas.get(clave)
    if (!visto) vistas.set(clave, { veces: 1, ultimo: apunte })
    else {
      visto.veces += 1
      if (porFechaDesc(apunte, visto.ultimo) < 0) visto.ultimo = apunte
    }
  }

  return [...vistas.values()]
    .filter(vista => vista.veces > 1)
    .sort((a, b) => (a.veces === b.veces ? porFechaDesc(a.ultimo, b.ultimo) : b.veces - a.veces))
    .slice(0, tope)
    .map(vista => ({
      texto: vista.ultimo.description?.trim() ?? '',
      budgetId: vista.ultimo.budget_id,
    }))
}

/** Las partidas en el orden de «Lo fijo» y, a igualdad, por nombre. */
export function partidasOrdenadas(budgets: Budget[]): Budget[] {
  return [...budgets].sort((a, b) => (
    a.sort_order === b.sort_order ? a.name.localeCompare(b.name, 'es') : a.sort_order - b.sort_order
  ))
}

/**
 * Las mismas, ordenadas por lo que se usa cada una al apuntar: solo en el
 * formulario del apunte, para que la partida de la compra salga la primera. Las
 * que nunca se han usado se quedan detrás en su orden de siempre.
 */
export function partidasPorUso(budgets: Budget[], expenses: Expense[]): Budget[] {
  const usos = new Map<string, number>()
  for (const apunte of expenses) {
    if (apunte.kind !== 'gasto' || !apunte.budget_id) continue
    usos.set(apunte.budget_id, (usos.get(apunte.budget_id) ?? 0) + 1)
  }
  if (usos.size === 0) return partidasOrdenadas(budgets)
  return partidasOrdenadas(budgets).sort((a, b) => (usos.get(b.id) ?? 0) - (usos.get(a.id) ?? 0))
}

/**
 * El borrador que reconstruye un apunte guardado, sin su huella del banco: sirve para
 * editarlo y, con la huella añadida, para volver a crearlo.
 */
export function borradorDeApunte(apunte: Expense): ExpenseDraft {
  return {
    kind: apunte.kind,
    amount: centsToInput(apunte.amount_cents),
    date: apunte.date,
    description: apunte.description ?? '',
    budget_id: apunte.budget_id,
    child_id: apunte.child_id,
    member_id: apunte.member_id,
  }
}
