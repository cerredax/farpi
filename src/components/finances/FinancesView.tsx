'use client'

import { format, parseISO, subDays } from 'date-fns'
import { useState } from 'react'
import { ChevronDown, Plus } from 'lucide-react'
import { AjusteDelMesSheet } from './AjusteDelMesSheet'
import { BorrarApuntesDelMes } from './BorrarApuntesDelMes'
import { BudgetBar } from './BudgetBar'
import { BudgetSheet } from './BudgetSheet'
import { CadaMesPanel } from './CadaMesPanel'
import { CierreDelMes } from './CierreDelMes'
import { CuentaDelMes } from './CuentaDelMes'
import { ExpenseSheet } from './ExpenseSheet'
import { FixedEntrySheet } from './FixedEntrySheet'
import { ListaDeApuntes } from './ListaDeApuntes'
import { QuoteGroupCard } from './QuoteGroupCard'
import { QuoteSheet } from './QuoteSheet'
import { ResumenPanel } from './ResumenPanel'
import { useFinanzasState, type PestañaFinanzas } from './useFinanzasState'
import { EmptyState } from '@/components/ui/EmptyState'
import { SectionLink } from '@/components/ui/SectionLink'
import { BetaBadge } from '@/components/ui/BetaBadge'
import { ViewHeader } from '@/components/ui/ViewHeader'
import { getLocalDateString, parseLocalDate } from '@/lib/date-utils'
import { formatCents } from '@/lib/finanzas'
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
type EstadoFinanzas = ReturnType<typeof useFinanzasState>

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
      <div className="max-w-lg mx-auto px-4 py-6 space-y-5 lg:max-w-4xl lg:px-6">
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

        <div id="panel-mes" role="tabpanel" aria-labelledby="tab-mes" hidden={s.pestaña !== 'mes'} className="space-y-5">
          {/* La búsqueda manda sobre el mes (que es el filtro): mientras haya algo
              escrito se enseña lo encontrado, y la cuenta, las partidas y el
              cierre se van porque son de un mes y la lista ya no lo es. */}
          {s.buscando ? (
            <section aria-label={t.busqueda.aria} className="space-y-5">
              {s.encontrados.length === 0 ? (
                <EmptyState
                  emoji="🔍"
                  title={t.busqueda.sinCoincidencias}
                  description={t.busqueda.ningunApunte(s.busqueda.trim())}
                />
              ) : (
                <>
                  {/* La cifra es la mitad de la razón para buscar. */}
                  <p className="px-1 text-[13px] text-muted">
                    {t.busqueda.apuntes(s.encontrados.length)}
                    {t.busqueda.con(s.busqueda.trim())}
                    {s.encontrado.gastado > 0 && (
                      <>
                        {t.busqueda.seHanIdo}
                        <span className="font-bold text-ink">{formatCents(s.encontrado.gastado)}</span>
                      </>
                    )}
                    {s.encontrado.ingresado > 0 && (
                      <>
                        {s.encontrado.gastado > 0 ? t.busqueda.yEntraron : t.busqueda.entraron}
                        <span className="font-bold text-primary-strong">{formatCents(s.encontrado.ingresado)}</span>
                      </>
                    )}
                    .
                  </p>

                  <ListaDeApuntes
                    grupos={s.porMeses}
                    rotulo={rotuloDeMes}
                    budgets={s.budgets}
                    members={s.members}
                    kids={s.kids}
                    onEdit={s.abrirApunte}
                  />
                </>
              )}
            </section>
          ) : (
            <>
              <CuentaDelMes
                cuenta={s.cuenta}
                fijos={s.plantilla.fijos}
                nombreDelMes={nombreDelMes}
                meses={s.meses}
                mes={s.mes}
                mesActual={s.mesActual}
                onElegirMes={s.elegirMes}
                reparto={s.repartoPorPersona}
                copiaVacia={s.copiaVacia}
                previsionAbierta={s.previsionAbierta}
                onVerPrevision={s.alternarPrevision}
                onPonerFijos={() => s.setPestaña('plantilla')}
                // Solo se pueden tocar las líneas con `fixedId` (espejo de la
                // plantilla; las de un mes cerrado no). Abre el ajuste **de este mes**.
                onAjustarFijo={s.abrirAjusteDelMes}
              />

              {/* En un mes por venir y sin previsión pedida no hay nada que medir. */}
              {(!s.esPorVenir || s.previsionAbierta) && (
                <section aria-label={t.partidas.aria} className="space-y-2">
                  <div className="flex items-center justify-between gap-3 px-1">
                    {/* Plegadas al entrar: ocupaban media pantalla de móvil entre la
                        cuenta del mes y el día a día. El número va en el título
                        porque plegado es lo único que se ve. */}
                    <h2 className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setPartidasAbiertas(v => !v)}
                        aria-expanded={partidasAbiertas}
                        aria-controls="partidas-del-mes"
                        className="-ml-2 flex min-h-11 items-center gap-1.5 px-2 text-xs font-bold uppercase tracking-widest text-muted transition-colors hover:text-ink"
                      >
                        {t.partidas.titulo}
                        {s.resumen.length > 0 && (
                          <span className="tabular-nums">({s.resumen.length})</span>
                        )}
                        <ChevronDown
                          size={14}
                          strokeWidth={2.4}
                          aria-hidden
                          className={`transition-transform ${partidasAbiertas ? 'rotate-180' : ''}`}
                        />
                      </button>
                    </h2>
                    {/* Solo se ofrece añadir donde las partidas son las vivas
                        (`planVivo`): una partida es de la plantilla, no de un mes
                        pasado. `-mr-2` y el relleno agrandan la zona de toque sin
                        mover el texto. */}
                    {s.planVivo && (
                      <button
                        type="button"
                        onClick={() => s.abrirPartida(null)}
                        className="-mr-2 flex min-h-11 items-center gap-1 px-2 text-xs font-bold text-primary-strong"
                      >
                        <Plus size={14} strokeWidth={2.6} aria-hidden />
                        {t.partida.nueva}
                      </button>
                    )}
                  </div>

                  {/* Plegadas, pero diciendo cuánto queda: una línea por partida,
                      sin barra. Tocar el título abre el detalle. */}
                  {!partidasAbiertas && s.resumen.length > 0 && (
                    <ul aria-label={t.partidas.ariaCuantoQueda} className="flex flex-wrap gap-x-3 gap-y-1 px-1">
                      {s.resumen.map(r => (
                        <li key={r.partida.key} className="text-[13px] text-muted">
                          {r.partida.emoji && <span aria-hidden>{r.partida.emoji} </span>}
                          {r.partida.name}:{' '}
                          {r.pasado ? (
                            <span className="font-semibold tabular-nums text-danger-strong">
                              {t.partidas.deMas(formatCents(Math.abs(r.restante)))}
                            </span>
                          ) : (
                            <>
                              {!t.partidas.quedanAlFinal && `${t.partidas.quedan} `}
                              <span className="font-semibold tabular-nums text-ink">{formatCents(r.restante)}</span>
                              {t.partidas.quedanAlFinal && ` ${t.partidas.quedan}`}
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  {partidasAbiertas && (
                    <div id="partidas-del-mes" className="space-y-2">
                      {s.resumen.length === 0 ? (
                        /* Las tres ramas dicen por qué no hay ninguna: no es lo mismo
                            un mes sin partidas que uno del que no se guardó el plan. */
                        <EmptyState
                          emoji="🎯"
                          title={s.planVivo
                            ? t.partidas.vacia
                            : s.planCongelado
                              ? t.partidas.cerradaSinPartidas
                              : t.partidas.sinPlan}
                        />
                      ) : (
                        s.resumen.map(r => (
                          <BudgetBar
                            key={r.partida.key}
                            resumen={r}
                            members={s.members}
                            kids={s.kids}
                            onEdit={s.planVivo && r.partida.budgetId
                              ? () => s.abrirPartidaPorId(r.partida.budgetId as string)
                              : undefined}
                            onEditApunte={s.abrirApunte}
                          />
                        ))
                      )}
                    </div>
                  )}
                </section>
              )}

              <section aria-label={t.diaADia.titulo} className="space-y-2">
                <h2 className="px-1 text-xs font-bold uppercase tracking-widest text-muted">
                  {t.diaADia.titulo} {s.delMes.length > 0 && <span className="text-muted">({s.delMes.length})</span>}
                </h2>

                {/* En un mes por venir el hueco invita a apuntar, no explica. */}
                {s.delMes.length === 0 ? (
                  <EmptyState
                    emoji={s.esPorVenir ? '📆' : '🧾'}
                    title={s.esPorVenir
                      ? t.diaADia.nadaPorVenir
                      : s.esMesActual ? t.diaADia.nadaEsteMes : t.diaADia.nadaEseMes}
                  />
                ) : (
                  /* Repartido por días, con la cifra de cada uno. */
                  <ListaDeApuntes
                    grupos={s.porDias}
                    rotulo={rotuloDeDia}
                    conFecha={false}
                    budgets={s.budgets}
                    members={s.members}
                    kids={s.kids}
                    onEdit={s.abrirApunte}
                  />
                )}
                {/* El extracto del banco, al pie: se hace una vez al mes. No se
                    ofrece en un mes por venir. */}
                {!s.esPorVenir && (
                  <div className="flex items-center gap-2">
                    <SectionLink href="/finances/importar">{t.diaADia.traerExtracto}</SectionLink>
                    <BetaBadge />
                  </div>
                )}

                {/* Debajo de la lista, no en `ViewHeader`, pegado al `+`. */}
                <BorrarApuntesDelMes
                  apuntes={s.delMes}
                  nombreDelMes={nombreDelMes}
                  onBorrar={s.deleteExpenses}
                />
              </section>

              {/* Al pie de la pestaña: cerrar es lo que se hace cuando se ha
                  terminado de mirar el mes. */}
              <CierreDelMes
                nombreDelMes={nombreDelMes}
                sePuedeCerrar={s.sePuedeCerrarYa}
                sePuedeReabrir={s.sePuedeReabrir}
                sePuedePonerACero={s.sePuedePonerACero}
                onCerrar={s.cerrarMesYa}
                onReabrir={s.reabrirMes}
                onPonerACero={s.ponerMesACero}
              />
            </>
          )}
        </div>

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
