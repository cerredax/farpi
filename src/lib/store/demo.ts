import { addDays, addMonths, differenceInCalendarDays } from 'date-fns'
import { getLocalDateString, parseLocalDate } from '../date-utils'
import { ciudadesDeDemo } from '../tiempo'
import { plantillaDemo } from './db'

const REFERENCIA = parseLocalDate('2026-06-17')

/** Desplaza días de calendario locales y conserva la hora de cada cita. */
export function crearDemo(hoy: Date) {
  const demo = structuredClone(plantillaDemo)
  const dias = differenceInCalendarDays(hoy, REFERENCIA)
  const desplazar = (fecha: string) =>
    getLocalDateString(addDays(parseLocalDate(fecha.slice(0, 10)), dias)) + fecha.slice(10)

  const registros = [
    ...demo.families, ...demo.members, ...demo.kids, ...demo.events, ...demo.tasks,
    ...demo.lists, ...demo.listItems, ...demo.mealPlans, ...demo.notes,
    ...demo.fixedEntries, ...demo.budgets, ...demo.expenses, ...demo.quotes, ...demo.documents,
  ]
  for (const registro of registros) {
    registro.created_at = desplazar(registro.created_at)
    if ('updated_at' in registro) registro.updated_at = desplazar(registro.updated_at)
  }

  const madrid = ciudadesDeDemo('Madrid')[0]
  demo.families[0].weather_city = madrid.nombre
  demo.families[0].weather_lat = madrid.lat
  demo.families[0].weather_lon = madrid.lon

  for (const hijo of demo.kids) {
    if (hijo.birth_date) hijo.birth_date = desplazar(hijo.birth_date)
  }
  for (const evento of demo.events) {
    evento.start_at = desplazar(evento.start_at)
    if (evento.end_at) evento.end_at = desplazar(evento.end_at)
    if (evento.birth_year) evento.birth_year += hoy.getFullYear() - REFERENCIA.getFullYear()
  }
  for (const tarea of demo.tasks) {
    if (tarea.due_date) tarea.due_date = desplazar(tarea.due_date)
    if (tarea.completed_at) tarea.completed_at = desplazar(tarea.completed_at)
    if (tarea.id === 't2') tarea.due_date = getLocalDateString(addDays(hoy, 1))
  }
  for (const item of demo.listItems) {
    if (item.completed_at) item.completed_at = desplazar(item.completed_at)
  }
  for (const comida of demo.mealPlans) comida.date = desplazar(comida.date)
  for (const presupuesto of demo.quotes) {
    if (presupuesto.valid_until) presupuesto.valid_until = desplazar(presupuesto.valid_until)
  }
  for (const documento of demo.documents) {
    if (documento.expires_on) documento.expires_on = desplazar(documento.expires_on)
    if (documento.id === 'd5') {
      documento.description = 'Pedir cita para renovarlo'
      documento.expires_on = getLocalDateString(addDays(hoy, 14))
    }
  }

  // El día 1 también hay gastos del mes. Los demás apuntes conservan su antigüedad.
  for (const apunte of demo.expenses) apunte.date = desplazar(apunte.date)

  // Los cierres siguen meses completos. La app cierra el mes anterior al arrancar.
  for (const [indice, plan] of demo.monthPlans.entries()) {
    const mes = addMonths(hoy, indice - demo.monthPlans.length - 1)
    plan.month = getLocalDateString(mes).slice(0, 7)
    plan.closed_at = getLocalDateString(addMonths(mes, 1)).slice(0, 7) + '-01T05:00:00'
    for (const linea of plan.lines) {
      linea.month = plan.month
      linea.created_at = plan.closed_at
    }
  }
  return demo
}
