import { useMemo } from 'react'
import {
  conceptosRepetidos, conVariacion, cuentasDelAño, gastoAcumulado, mesVecino,
  partidasQueSePasan, plantillaDelMes, repartoAcumulado, repartoDeLoQueEntra,
  repartoPorPartida, ritmoHabitual, type PlantillaDelMes,
} from '@/lib/budgets'
import { useT } from '@/lib/i18n/contexto'
import { useStore } from '@/lib/store-context'

export function useEstadisticas(mes: string, mesActual: string, plantilla: PlantillaDelMes) {
  const { fixedEntries, fixedOverrides, budgets, monthPlans, expenses } = useStore()
  const textosReparto = useT().finanzas.reparto

  // El reparto del mes, con **cuánto ha cambiado cada trozo** frente al anterior.
  // El mes de al lado se resuelve con su propia plantilla —la que valía entonces—
  // porque compararse con los límites de hoy sería comparar dos cosas distintas.
  const reparto = useMemo(() => {
    const anterior = mesVecino(mes, -1)
    return conVariacion(
      repartoPorPartida(plantilla, expenses, mes, undefined, textosReparto),
      repartoPorPartida(
        plantillaDelMes(anterior, mesActual, fixedEntries, fixedOverrides, budgets, monthPlans),
        expenses,
        anterior,
        undefined,
        textosReparto,
      ),
    )
  }, [plantilla, expenses, mes, mesActual, fixedEntries, fixedOverrides, budgets, monthPlans, textosReparto])

  // Los tres datos de «Estadísticas» que no salen de la serie ni del reparto.
  const acumulado = useMemo(() => gastoAcumulado(expenses, mes), [expenses, mes])
  const ritmo = useMemo(
    () => ritmoHabitual(monthPlans, expenses, mesActual),
    [monthPlans, expenses, mesActual],
  )
  const sePasan = useMemo(
    () => partidasQueSePasan(mesActual, 6, mesActual, fixedEntries, fixedOverrides, budgets, monthPlans, expenses),
    [mesActual, fixedEntries, fixedOverrides, budgets, monthPlans, expenses],
  )
  const entrada = useMemo(
    () => repartoDeLoQueEntra(plantilla, expenses, mes),
    [plantilla, expenses, mes],
  )
  // ─── Las tres cuentas del año, que son de lo que va «Estadísticas» ──────
  //
  // El año natural y no una ventana móvil: es el periodo que la gente ya tiene
  // en la cabeza. Se saca del **mes de hoy** y no del que se esté mirando, igual
  // que la serie: mirando junio, el año sigue siendo el año.
  const añoActual = mesActual.slice(0, 4)
  const delAño = useMemo(
    () => cuentasDelAño(añoActual, mesActual, fixedEntries, fixedOverrides, budgets, monthPlans, expenses),
    [añoActual, mesActual, fixedEntries, fixedOverrides, budgets, monthPlans, expenses],
  )
  // En qué se va, sumando el año entero. Se le pasan **los meses que la propia
  // cuenta del año encontró**, que ya vienen filtrados: los que no tienen plan y
  // los que no han llegado no están ahí.
  const repartoDelAño = useMemo(
    () => repartoAcumulado(
      delAño.meses.map(m => m.mes),
      mesActual, fixedEntries, fixedOverrides, budgets, monthPlans, expenses, undefined, textosReparto,
    ),
    [delAño, mesActual, fixedEntries, fixedOverrides, budgets, monthPlans, expenses, textosReparto],
  )
  const repetidos = useMemo(() => conceptosRepetidos(expenses, añoActual), [expenses, añoActual])

  return { reparto, acumulado, ritmo, sePasan, entrada, delAño, repartoDelAño, repetidos }
}
