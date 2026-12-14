'use client'

import { useState } from 'react'
import { Mic } from 'lucide-react'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { BotonMicrofono, ErrorDeDictado } from '@/components/ui/BotonMicrofono'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { ViewHeader } from '@/components/ui/ViewHeader'
import { MINIMO_PARA_BUSCAR } from '@/lib/constants'
import { useT } from '@/lib/i18n/contexto'
import { normalizaParaBuscar } from '@/lib/text'
import { ItemMatchCard } from './ItemMatchCard'
import { ListCard } from './ListCard'
import { ListDetailView } from './ListDetailView'
import { ListSheet } from './ListSheet'
import { ItemSheet } from './ItemSheet'
import { MoveItemSheet } from './MoveItemSheet'
import { useListsState } from './useListsState'
import { AccionesDeDictado, PropuestaDeItems, useDictarItems } from './useDictarItems'

export function ListsView() {
  const s = useListsState()
  const { vista: t, dictado: tDictado } = useT().listas
  const [dictando, setDictando] = useState(false)
  const [listaElegida, setListaElegida] = useState('')
  const [texto, setTexto] = useState('')
  const compra = s.lists.find(lista =>
    ['compra', 'lista de la compra', 'shopping', 'shopping list'].includes(normalizaParaBuscar(lista.name.trim())),
  )
  const listaDeDestino = s.lists.find(lista => lista.id === listaElegida) ?? compra ??
    (s.lists.length === 1 ? s.lists[0] : undefined)
  const voz = useDictarItems(listaDeDestino?.id, () => {
    setDictando(false)
    setTexto('')
  })

  function abrirDictado() {
    setDictando(true)
    if (listaDeDestino && voz.dictado.soportado) voz.dictado.iniciar()
  }

  function cerrarDictado() {
    if (voz.guardando) return
    voz.descartar()
    setDictando(false)
    setTexto('')
  }

  const listSheet = (
    <ListSheet
      key={s.listSheetKey}
      open={s.listSheetOpen}
      mode={s.listMode}
      initial={s.editingList}
      itemsCount={s.itemsDeListaEditada}
      onClose={() => s.setListSheetOpen(false)}
      onCreate={s.createList}
      onUpdate={s.updateList}
      onDelete={s.handleDeleteList}
    />
  )

  if (s.selectedList) {
    return (
      // Una lista abierta es una columna de ítems: no gana nada por ser más
      // ancha que el ojo, pero 512 px en un monitor es angosto. `3xl` es el
      // término medio.
      <div className="max-w-lg mx-auto h-full flex flex-col lg:max-w-3xl">
        <ListDetailView
          list={s.selectedList}
          items={s.selectedItems}
          onBack={() => s.setSelectedListId(null)}
          onToggle={s.toggleListItem}
          onQuantity={s.setListItemQuantity}
          historial={s.historialItems}
          onOpenEdit={() => s.openEditList(s.selectedList!)}
          onQuickAdd={text => s.handleCreateItem({ text })}
          onOpenEditItem={s.openEditItem}
        />
        {listSheet}
        {/* Solo para editar: apuntar se hace en la barra de abajo de la lista
            desde el 14-09-2026. `onCreate` va porque el contrato lo pide, pero
            aquí no hay camino que llegue a él. */}
        <ItemSheet
          key={s.itemSheetKey}
          open={s.itemSheetOpen}
          mode="edit"
          initial={s.editingItem}
          historial={s.historialItems}
          onMove={s.lists.length > 1 && s.editingItem
            // Se cierra el de editar antes de abrir el de mover: son dos sheets
            // hermanos y dos `fixed` a la vez, uno encima del otro, no se leen
            // como un paso siguiente sino como una avería.
            ? () => { s.setItemSheetOpen(false); s.openMoveItem(s.editingItem!) }
            : undefined}
          onClose={() => s.setItemSheetOpen(false)}
          onCreate={s.handleCreateItem}
          onUpdate={s.updateListItem}
          onDelete={s.deleteListItem}
        />
        <MoveItemSheet
          open={s.moveSheetOpen}
          item={s.movingItem}
          lists={s.lists}
          onClose={s.closeMoveItem}
          onMove={s.handleMoveItem}
        />
      </div>
    )
  }

  // Con cuatro ítems en total no hay nada que buscar: se ven de un vistazo.
  const puedeBuscar = s.allListItems.length >= MINIMO_PARA_BUSCAR
  const buscando = puedeBuscar && s.busqueda.trim().length > 0

  // El sheet va **fuera** del contenedor con `space-y-*`, como hermano suyo: ahí
  // dentro, `space-y` le pone `margin-bottom` a todos los hijos menos al último,
  // y a una caja `fixed bottom-0` ese margen le sube el ancla —el
  // `translate-y-full` deja de bastar y el sheet cerrado asoma sobre las
  // etiquetas de la barra de abajo—. Estaba dentro, y lo salvaba solo ser el
  // último hijo: cualquier cosa añadida detrás lo rompía sin tocarlo.
  return (
    <>
      <div className="max-w-lg mx-auto px-4 py-6 space-y-4 lg:max-w-5xl lg:px-6">
        <ViewHeader
          resumen={t.resumen(s.lists.length)}
          buscador={puedeBuscar ? {
            value: s.busqueda,
            onChange: s.setBusqueda,
            placeholder: t.buscarEnTodas(s.allListItems.length),
            ariaLabel: t.buscarEnTodasAria,
          } : null}
          onAdd={s.openCreateList}
          addLabel={t.nuevaLista}
        />

        {s.lists.length > 0 && (
          <Button type="button" variant="secondary" size="sm" onClick={abrirDictado} className="gap-2">
            <Mic size={16} aria-hidden />
            {tDictado.dictarCompra}
          </Button>
        )}

        {buscando ? (
          s.coincidencias.length === 0 ? (
            <EmptyState
              emoji="🔍"
              title={t.sinCoincidencias}
              description={t.ningunItem(s.busqueda.trim())}
            />
          ) : (
            <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-3 lg:items-start xl:grid-cols-3">
              <p className="field-label px-1 lg:col-span-2 xl:col-span-3">
                {t.resultados(s.coincidencias.length)}
              </p>
              {s.coincidencias.map(match => (
                <ItemMatchCard
                  key={match.id}
                  match={match}
                  onToggle={() => s.toggleListItem(match.id)}
                  onOpenList={() => s.abrirLista(match.list_id)}
                />
              ))}
            </div>
          )
        ) : s.lists.length === 0 ? (
          /* El emoji es el mismo 📋 con el que nace una lista sin el suyo, no el ✅
             que había: un tic aquí dice "hecho", que es justo lo contrario de lo
             que cuenta una lista. */
          <EmptyState
            emoji="📋"
            title={t.sinListas}
          />
        ) : (
          <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-3 lg:items-start xl:grid-cols-3">
            {s.lists.map(list => (
              <ListCard
                key={list.id}
                list={list}
                pendientes={s.pendingByListId.get(list.id) ?? []}
                onClick={() => s.abrirLista(list.id)}
              />
            ))}
          </div>
        )}
      </div>

      {listSheet}
      <BottomSheet
        open={dictando}
        title={tDictado.dictarCompra}
        onClose={cerrarDictado}
        footer={voz.propuesta && (
          <div className="px-5 pb-8 pt-3">
            <AccionesDeDictado dictado={voz} />
          </div>
        )}
      >
        <div className="space-y-3 px-5 pb-4">
          {!voz.propuesta && (
            <>
              <label className="block space-y-1">
                <span className="field-label">{tDictado.listaDeDestino}</span>
                <select
                  className="field-input w-full"
                  value={listaDeDestino?.id ?? ''}
                  disabled={voz.dictado.escuchando}
                  onChange={evento => setListaElegida(evento.target.value)}
                >
                  <option value="" disabled>{tDictado.eligeLista}</option>
                  {s.lists.map(lista => <option key={lista.id} value={lista.id}>{lista.name}</option>)}
                </select>
              </label>
              {voz.dictado.soportado && (
                <BotonMicrofono dictado={voz.dictado} disabled={!listaDeDestino} />
              )}
              {(!voz.dictado.soportado || voz.dictado.error) && !voz.dictado.escuchando && (
                <form className="space-y-3" onSubmit={evento => {
                  evento.preventDefault()
                  voz.preparar(texto)
                }}>
                  <p className="text-sm text-muted">{tDictado.escribirProductos}</p>
                  <label className="block space-y-1">
                    <span className="field-label">{tDictado.productos}</span>
                    <textarea
                      className="field-input w-full"
                      value={texto}
                      placeholder={tDictado.ejemploProductos}
                      onChange={evento => setTexto(evento.target.value)}
                      required
                    />
                  </label>
                  <Button type="submit" disabled={!listaDeDestino} className="min-h-11" fullWidth>
                    {tDictado.revisarProductos}
                  </Button>
                </form>
              )}
            </>
          )}
          <ErrorDeDictado dictado={voz.dictado} />
          <PropuestaDeItems dictado={voz} conAcciones={false} />
        </div>
      </BottomSheet>
    </>
  )
}
