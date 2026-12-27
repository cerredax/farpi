'use client'

import { format, parseISO, subDays } from 'date-fns'
import { useState } from 'react'
import { AjusteDelMesSheet } from './AjusteDelMesSheet'
import { BudgetSheet } from './BudgetSheet'
import { CadaMesPanel } from './CadaMesPanel'
import { ExpenseSheet } from './ExpenseSheet'
import { FixedEntrySheet } from './FixedEntrySheet'
import { QuoteGroupCard } from './QuoteGroupCard'
import { QuoteSheet } from './QuoteSheet'
import { ResumenPanel } from './ResumenPanel'
import { PanelDelMes } from './PanelDelMes'
import { useFinanzasState, type EstadoFinanzas, type PestañaFinanzas } from './useFinanzasState'
import { EmptyState } from '@/components/ui/EmptyState'
import { BetaBadge } from '@/components/ui/BetaBadge'
import { ViewHeader } from '@/components/ui/ViewHeader'
import { getLocalDateString, parseLocalDate } from '@/lib/date-utils'
import type { Diccionario } from '@/lib/i18n'
import { useIdioma, useT } from '@/lib/i18n/contexto'
import { localeDeFechas } from '@/lib/i18n/fechas'
import { capitalize } from '@/lib/text'

/**
 * Finanzas: qué pasa con el dinero de casa, en cuatro pestañas.
 *
 * Son cuatro preguntas distintas que comparten materia, en una barra segmentada
 * que las enseña las cuatro a la vez.
 *
 * Vocabulario: «presupuesto» es solo lo que cuesta algo que aún no se ha hecho;
 * el dinero del mes se reparte en **partidas**; lo que se apunta a mano es el
 * día a día, y cada fila es un **apunte**.
 *
 * Cada mes enseña lo que valía entonces: el en curso refleja la plantilla y el
 * terminado, la copia guardada al cerrarlo. Un mes por venir enseña lo que
 * quedaría con la plantilla de hoy, lo dice, y no ofrece apuntar ni cerrar.
 * Nadie cierra el mes a mano: lo hacen la app al arrancar y el cron.
 *
 * No sale en Inicio: "quedan 758 € este mes" es del mes, no de hoy.
 * Detalle en «Decisiones de producto» de `docs/architecture.md`.
 */

/**
 * Qué dice la cabecera en cada pestaña (el hueco de `resumen` de `ViewHeader`).
 */
const RESUMEN_DE_PESTAÑA: Record<PestañaFinanzas, (s: EstadoFinanzas, t: Diccionario['finanzas']['vista']) => string> = {
  mes: (s, t) => t.resumenMes(s.delMes.length),
  resumen: (s, t) => t.resumenEstadisticas(s.serie?.length ?? 0),
  plantilla: (s, t) => t.resumenFijos(s.ingresosFijos.length + s.gastosFijos.length, s.partidasPlantilla.length),
  presupuestos: (s, t) => t.resumenPresupuestos(s.grupos.length),
}

/**
 * Qué crea el `+`: uno solo, que hace lo de la pestaña que se mira. En «Fijos»
 * abre un gasto fijo (el tipo se elige dentro del sheet; las partidas tienen su
 * propio «+»). En «Estadísticas» abre un apunte, igual que «Este mes».
 */
const ETIQUETA_DE_ALTA: Record<PestañaFinanzas, 'altaApunte' | 'altaFijo' | 'altaPedido'> = {
  mes: 'altaApunte',
  resumen: 'altaApunte',
  plantilla: 'altaFijo',
  presupuestos: 'altaPedido',
}

export function FinancesView() {
  const s = useFinanzasState()
  const t = useT().finanzas
  const locale = localeDeFechas(useIdioma())

  /**
   * Si las partidas están desplegadas. Vive aquí y no en `useFinanzasState`
   * porque es postura de quien mira, no dato (como `SeccionPlegable`). No se
   * cierra al cambiar de mes: quien la abre suele estar comparando meses.
   */
  const [partidasAbiertas, setPartidasAbiertas] = useState(false)
  const [numerosAbiertos, setNumerosAbiertos] = useState(false)

  const nombreDelMes = capitalize(format(parseISO(`${s.mes}-01`), t.fechas.mesAnio, { locale }))

  /**
   * El rótulo de un día en «El día a día»: «Hoy» y «Ayer» con nombre. Ayer se
   * saca con `subDays` sobre la fecha local y no restando 86.400.000 ms, que en
   * el cambio de hora daría el día equivocado.
   */
  const ayer = getLocalDateString(subDays(parseLocalDate(s.hoy), 1))
  const rotuloDeDia = (fecha: string) => {
    if (fecha === s.hoy) return t.vista.hoy
    if (fecha === ayer) return t.vista.ayer
    return capitalize(format(parseISO(fecha), t.fechas.diaDeLista, { locale }))
  }

  /** El de un mes en los resultados de una búsqueda: con el año solo si no es el de hoy. */
  const rotuloDeMes = (mes: string) => capitalize(format(
    parseISO(`${mes}-01`),
    mes.slice(0, 4) === s.hoy.slice(0, 4) ? t.fechas.mes : t.fechas.mesAnio,
    { locale },
  ))

  return (
    // Los sheets van fuera del div de la pantalla (que lleva `space-y-5`): ese
    // margen haría asomar el `BottomSheet` cerrado sobre la barra de navegación.
    <>
      {/* `tabular-nums` para toda la pantalla (27-12-2026): es una pantalla de importes, y con cifras de
          ancho fijo los céntimos de una columna caen unos debajo de otros. Se hereda. */}
      <div className="max-w-lg mx-auto px-4 pt-5 pb-6 space-y-6 tabular-nums lg:max-w-4xl lg:px-6 lg:pt-6 lg:space-y-5">
        {/* El resumen cambia con la pestaña porque el `+` también. */}
        <ViewHeader
          resumen={RESUMEN_DE_PESTAÑA[s.pestaña](s, t.vista)}
          // El buscador, solo en «Este mes», que es donde están los apuntes.
          buscador={s.pestaña === 'mes' && s.puedeBuscar ? {
            value: s.busqueda,
            onChange: s.setBusqueda,
            placeholder: t.vista.buscar(s.totalApuntes),
            ariaLabel: t.vista.buscarAria,
          } : null}
          // El `+` sale también en los meses que no han llegado: se apunta lo que
          // se sabe que va a llegar para ver si ese mes cuadra.
          onAdd={() => {
            if (s.pestaña === 'plantilla') s.abrirFijoNuevo('gasto')
            else if (s.pestaña === 'presupuestos') s.abrirPedido(null)
            else s.abrirApunte(null)
          }}
          addLabel={t.vista[ETIQUETA_DE_ALTA[s.pestaña]]}
        />

        {/* Barra segmentada: un canal gris (`surface`) y la pestaña activa como
            tarjeta blanca con sombra. Ocupa el ancho y reparte lo que sobra
            (`flex-auto`) para que las cuatro quepan a 390 px sin bajar la letra;
            `whitespace-nowrap` evita que un rótulo parta y suba la barra.

            Los cuatro rótulos van en tinta, no los inactivos en gris: `muted`
            (#6E6861) sobre `surface` (#F0EDE8) da 4,24:1, por debajo del 4,5 que
            pide un texto de 13 px (con `hairline` de canal, 4,40:1). El activo se
            distingue por la tarjeta y el peso.

            En escritorio no se estira (`lg:w-fit`). */}
        <div
          role="tablist"
          aria-label={t.vista.seccionesAria}
          className="flex gap-1 rounded-2xl bg-surface p-1 lg:w-fit"
        >
          {/* Cuatro nombres de la misma forma gramatical. Las claves (`resumen`,
              `plantilla`) no coinciden con los rótulos. «Este mes» se queda corto
              al navegar a otro mes; el mes lo dice la tarjeta de debajo. */}
          {([
            { key: 'mes', label: t.vista.pestañas.mes },
            { key: 'resumen', label: t.vista.pestañas.resumen },
            { key: 'plantilla', label: t.vista.pestañas.plantilla },
            { key: 'presupuestos', label: t.vista.pestañas.presupuestos },
          ] as { key: PestañaFinanzas; label: string }[]).map(p => (
            <button
              key={p.key}
              type="button"
              role="tab"
              id={`tab-${p.key}`}
              aria-selected={s.pestaña === p.key}
              aria-controls={`panel-${p.key}`}
              onClick={() => s.setPestaña(p.key)}
              className={`min-h-11 flex-auto whitespace-nowrap rounded-xl px-2 text-[13px] text-ink transition-colors ${
                s.pestaña === p.key
                  ? 'bg-white font-bold shadow-sm'
                  : 'font-semibold hover:bg-white/60'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <PanelDelMes
          s={s}
          nombreDelMes={nombreDelMes}
          partidasAbiertas={partidasAbiertas}
          onPartidasAbiertas={setPartidasAbiertas}
          rotuloDeDia={rotuloDeDia}
          rotuloDeMes={rotuloDeMes}
        />

        <div id="panel-resumen" role="tabpanel" aria-labelledby="tab-resumen" hidden={s.pestaña !== 'resumen'}>
          {s.serie && (
            <ResumenPanel
              serie={s.serie}
              hoy={s.hoy}
              mes={s.mes}
              mesActual={s.mesActual}
              nombreDelMes={nombreDelMes}
              plantilla={s.plantilla}
              numerosAbiertos={numerosAbiertos}
              onNumerosAbiertos={setNumerosAbiertos}
            />
          )}
        </div>

        {/* Los totales salen de la **plantilla de hoy**, no del mes que se mira:
            esta pestaña no tiene mes. */}
        <div id="panel-plantilla" role="tabpanel" aria-labelledby="tab-plantilla" hidden={s.pestaña !== 'plantilla'}>
          <CadaMesPanel
            ingresos={s.ingresosFijos}
            gastos={s.gastosFijos}
            partidas={s.partidasPlantilla}
            totalIngresos={s.totalIngresosFijos}
            totalGastos={s.totalGastosFijos}
            totalPartidas={s.totalPartidas}
            paraElMes={s.totalIngresosFijos - s.totalGastosFijos}
            members={s.members}
            kids={s.kids}
            onNuevoFijo={s.abrirFijoNuevo}
            onEditarFijo={s.abrirFijo}
            onNuevaPartida={() => s.abrirPartida(null)}
            onEditarPartida={s.abrirPartida}
          />
        </div>

        <div
          id="panel-presupuestos"
          role="tabpanel"
          aria-labelledby="tab-presupuestos"
          hidden={s.pestaña !== 'presupuestos'}
          className="space-y-3"
        >
          <p className="px-1 text-xs text-muted">
            <BetaBadge />{' '}
            {t.presupuestos.intro}
          </p>

          {s.grupos.length === 0 ? (
            <EmptyState
              emoji="📄"
              title={t.presupuestos.vacio}
            />
          ) : (
            s.grupos.map(grupo => (
              <QuoteGroupCard
                key={grupo.titulo}
                grupo={grupo}
                hoy={s.hoy}
                onEdit={quote => s.abrirPedido(quote)}
                onStatus={(id, estado) => s.setQuoteStatus(id, estado)}
                onApuntar={s.abrirApunteDeUnPresupuesto}
              />
            ))
          )}
        </div>
      </div>

      <FixedEntrySheet
        key={s.fixedKey}
        open={s.fixedSheetOpen}
        initial={s.editingFixed}
        kindPorDefecto={s.kindNuevoFijo}
        onClose={() => s.setFixedSheetOpen(false)}
        onSave={s.guardarFijo}
        onDelete={s.deleteFixedEntry}
      />

      {/* Lo que un fijo costó **en este mes**: se abre desde el desglose de «Este
          mes», así que el mes que ajusta es siempre el que se mira. */}
      <AjusteDelMesSheet
        key={s.ajusteKey}
        open={s.ajusteSheetOpen}
        fijo={s.ajustando}
        nombreDelMes={nombreDelMes}
        onClose={() => s.setAjusteSheetOpen(false)}
        onSave={s.guardarAjuste}
        onQuitar={s.quitarAjuste}
        onEditarFijo={() => s.ajustando?.fixedId && s.abrirFijoPorId(s.ajustando.fixedId)}
      />

      <ExpenseSheet
        key={s.expenseKey}
        open={s.expenseSheetOpen}
        initial={s.editingExpense}
        // Nace hoy si se mira este mes; si no, el día 1 del mes que se mira, o
        // desaparecería de la lista al guardarlo.
        fechaPorDefecto={s.esMesActual ? s.hoy : `${s.mes}-01`}
        // Cuánto y para qué era un presupuesto aceptado (sin fecha ni partida).
        empezado={s.apunteDeUnPresupuesto}
        budgets={s.budgets}
        onClose={() => s.setExpenseSheetOpen(false)}
        onSave={s.guardarApunte}
        onDelete={s.deleteExpense}
      />

      <BudgetSheet
        key={s.budgetKey}
        open={s.budgetSheetOpen}
        initial={s.editingBudget}
        onClose={() => s.setBudgetSheetOpen(false)}
        onSave={s.guardarPartida}
        onDelete={s.deleteBudget}
      />

      <QuoteSheet
        key={s.quoteKey}
        open={s.quoteSheetOpen}
        initial={s.editingQuote}
        titulos={s.titulos}
        onClose={() => s.setQuoteSheetOpen(false)}
        onSave={s.guardarPedido}
        onDelete={s.deleteQuote}
      />
    </>
  )
}
