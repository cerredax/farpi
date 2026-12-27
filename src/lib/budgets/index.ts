/**
 * El dinero del mes: lo que la pantalla de Finanzas necesita saber y no está guardado en ninguna fila.
 * Funciones puras sobre lo que el store ya tiene en memoria: no hay vistas ni sumas guardadas,
 * porque un total precalculado es un número que se queda viejo sin que nadie se entere.
 * Los presupuestos pedidos viven en `quotes.ts`.
 */

export { mesDe, mesVecino, mesCorto, mesesNavegables, diasDelMes, debeCerrarseElMesPasado } from './meses'
export { borradorDeApunte, apuntesDelMes, soloGastos, soloIngresos, sumaDe, agrupaApuntesPorDia, agrupaApuntesPorMes, buscaApuntes, descripcionesFrecuentes, conceptosRepetidos, partidasOrdenadas, partidasPorUso } from './apuntes'
export type { GrupoDeApuntes, ApunteSugerido, ConceptoRepetido } from './apuntes'
export { fijosDe, sumaDeFijos, ajusteDelMes, existiaEnElMes, plantillaDelMes, sumaDeLineas } from './plantilla'
export type { FijoDelMes, PartidaDelMes, OrigenDelMes, PlantillaDelMes } from './plantilla'
export { repartoPorPartida, conVariacion, repartoAcumulado, repartoDelMes, repartoDeLoQueEntra } from './reparto'
export type { TextosDelReparto, TrozoDelReparto, Aportacion, RepartoDeLoQueEntra } from './reparto'
export { cuentaDelMes, fraseDelSaldo, resumenPartidas, gastoAcumulado, ritmoHabitual, partidasQueSePasan } from './cuenta'
export type { CuentaDelMes, FraseDelSaldo, ResumenPartida, PartidaQueSePasa } from './cuenta'
export { serieDeMeses, mediaQueQueda, cuentasDelAño } from './serie'
export type { MesDeLaSerie, CuentasDelAño } from './serie'
