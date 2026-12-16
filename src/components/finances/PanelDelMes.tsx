'use client'

import { ChevronDown, Plus } from 'lucide-react'
import { BorrarApuntesDelMes } from './BorrarApuntesDelMes'
import { BudgetBar } from './BudgetBar'
import { CierreDelMes } from './CierreDelMes'
import { CuentaDelMes } from './CuentaDelMes'
import { ListaDeApuntes } from './ListaDeApuntes'
import type { EstadoFinanzas } from './useFinanzasState'
import { BetaBadge } from '@/components/ui/BetaBadge'
import { EmptyState } from '@/components/ui/EmptyState'
import { SectionLink } from '@/components/ui/SectionLink'
import { formatCents } from '@/lib/finanzas'
import { useT } from '@/lib/i18n/contexto'

interface PanelDelMesProps {
  s: EstadoFinanzas
  nombreDelMes: string
  /** Si las partidas están desplegadas: postura de quien mira, no dato, y vive en la vista. */
  partidasAbiertas: boolean
  onPartidasAbiertas: (abiertas: (anteriores: boolean) => boolean) => void
  rotuloDeDia: (fecha: string) => string
  rotuloDeMes: (mes: string) => string
}

/** La pestaña «Este mes»: la cuenta, las partidas y el día a día, o lo encontrado si se busca. */
export function PanelDelMes({ s, nombreDelMes, partidasAbiertas, onPartidasAbiertas, rotuloDeDia, rotuloDeMes }: PanelDelMesProps) {
  const t = useT().finanzas

  return (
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
                    onClick={() => onPartidasAbiertas(v => !v)}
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
  )
}
