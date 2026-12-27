import { useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ROUTES } from '@/lib/constants'
import { useStore } from '@/lib/store-context'
import {
  PARAMETRO_VISTA_DE_LISTAS,
  selectCestaDestino,
  selectItemMatches,
  selectLoQueFalta,
  selectPendingTextsByList,
  selectSortedLists,
  vistaDeListas,
  type VistaDeListas,
} from '@/lib/selectors'
import type { List, ListItem, ListItemDraft } from '@/types'

export function useListsState() {
  const {
    lists, allListItems,
    createList, updateList, deleteList,
    createListItem, updateListItem, deleteListItem, toggleListItem, setListItemQuantity,
  } = useStore()

  const [selectedListId, setSelectedListId] = useState<string | null>(null)
  const [busqueda,       setBusqueda]       = useState('')
  const [listSheetOpen,  setListSheetOpen]  = useState(false)
  const [itemSheetOpen,  setItemSheetOpen]  = useState(false)
  const [moveSheetOpen,  setMoveSheetOpen]  = useState(false)
  const [editingList,    setEditingList]    = useState<List | null>(null)
  const [editingItem,    setEditingItem]    = useState<ListItem | null>(null)
  const [movingItem,     setMovingItem]     = useState<ListItem | null>(null)
  const [listMode,       setListMode]       = useState<'create' | 'edit'>('create')
  const [itemMode,       setItemMode]       = useState<'create' | 'edit'>('edit')
  /** A qué lista va lo que se apunta desde «Lo que falta»; `null` hasta que se elige (vale la de la cesta). */
  const [destinoElegido, setDestino]        = useState<string | null>(null)

  /*
   * **La vista la dice la URL y solo la URL** (27-12-2026), como la pestaña de Ajustes: así aguanta una recarga,
   * «Ver todo lo que falta» de Inicio entra en ella y la barra de abajo (`/lists`, sin parámetro) sigue abriendo
   * «Por lista». Cambiarla es `replace`: no deja pasos atrás dentro de la pantalla, y «atrás» después de entrar
   * desde Inicio vuelve a Inicio.
   */
  const router = useRouter()
  const params = useSearchParams()
  const vistaPedida = vistaDeListas(params.get(PARAMETRO_VISTA_DE_LISTAS))
  function cambiarVista(vista: VistaDeListas) {
    router.replace(vista === 'falta' ? `${ROUTES.lists}?${PARAMETRO_VISTA_DE_LISTAS}=falta` : ROUTES.lists, { scroll: false })
  }

  // Las claves llevan prefijo porque los dos sheets son hermanos: sin él, al
  // no haber nada en edición ambos valían 'create' y React avisaba de claves
  // duplicadas, con riesgo de confundir el estado de un formulario con el otro.
  const listSheetKey = editingList ? `list-edit-${editingList.id}` : 'list-create'
  const itemSheetKey = editingItem ? `item-edit-${editingItem.id}` : 'item-create'

  function openCreateList()         { setEditingList(null);  setListMode('create'); setListSheetOpen(true) }
  function openEditList(l: List)    { setEditingList(l);     setListMode('edit');   setListSheetOpen(true) }
  // Sin `openAddItem`: el sheet de ítem dejó de crear el 14-09-2026, cuando la
  // lista estrenó la barra de apuntar de abajo. Lo que apunta sigue siendo
  // `handleCreateItem`, que ahora llama esa barra.
  function openEditItem(i: ListItem){ setEditingItem(i);     setItemMode('edit');   setItemSheetOpen(true) }
  /** Apuntar algo desde «Lo que falta», eligiendo la lista (arranca en la de la cesta, la que más tiene pendiente). */
  function openAddItem()            { setEditingItem(null);  setItemMode('create'); setDestino(null); setItemSheetOpen(true) }

  function handleDeleteList(id: string)           { deleteList(id); setSelectedListId(null) }
  function handleCreateItem(draft: ListItemDraft) {
    return selectedListId ? createListItem(selectedListId, draft) : Promise.resolve(false)
  }

  // Al cerrar solo se baja la persiana: el ítem sigue puesto hasta que se abra
  // otro. Si se borrara aquí, el sheet se quedaría sin título y sin lista de
  // origen que excluir durante los 300 ms que tarda en salir de pantalla.
  function openMoveItem(i: ListItem) { setMovingItem(i); setMoveSheetOpen(true) }
  function closeMoveItem()           { setMoveSheetOpen(false) }

  /** Mover conserva el texto: solo cambia de lista. */
  function handleMoveItem(listId: string) {
    if (movingItem) updateListItem(movingItem.id, { text: movingItem.text, list_id: listId })
  }

  const listItemsByListId = useMemo(() => {
    const porLista = new Map<string, ListItem[]>()
    for (const item of allListItems) {
      const items = porLista.get(item.list_id)
      if (items) items.push(item)
      else porLista.set(item.list_id, [item])
    }
    return porLista
  }, [allListItems])

  const pendingByListId = useMemo(() => selectPendingTextsByList(allListItems), [allListItems])

  // Cuántos ítems se lleva por delante borrar la lista que se está editando.
  // Aquí el número no es adorno —en las tarjetas se quitó a propósito—: es
  // justo la consecuencia que el sheet tiene que decir antes de preguntar.
  const itemsDeListaEditada = editingList ? listItemsByListId.get(editingList.id)?.length ?? 0 : 0

  const selectedList  = selectedListId ? lists.find(l => l.id === selectedListId) ?? null : null
  const selectedItems = selectedListId ? listItemsByListId.get(selectedListId) ?? [] : []

  // Las que tienen algo pendiente arriba, y cada grupo por orden alfabético.
  const listasOrdenadas = useMemo(() => selectSortedLists(lists, allListItems), [lists, allListItems])

  const coincidencias = selectItemMatches(allListItems, lists, busqueda)

  // Sin listas no hay nada que faltar ni lista a la que apuntar: se ve «Por lista», con su vacío y su `+`.
  const vista: VistaDeListas = lists.length === 0 ? 'listas' : vistaPedida
  // Lo que falta sale de `allListItems`, el mismo estado que la lista abierta y que Inicio: no hay copia que sincronizar.
  const loQueFalta = useMemo(() => selectLoQueFalta(lists, allListItems, busqueda), [lists, allListItems, busqueda])
  const cesta = useMemo(() => selectCestaDestino(listasOrdenadas, allListItems.filter(i => !i.completed)), [listasOrdenadas, allListItems])
  const destino = destinoElegido && lists.some(l => l.id === destinoElegido) ? destinoElegido : cesta?.id ?? null
  function handleCreateEnDestino(draft: ListItemDraft) {
    return destino ? createListItem(destino, draft) : Promise.resolve(false)
  }
  const historialItems = allListItems.map(item => item.text)

  /** Al entrar en una lista desde un resultado, la búsqueda ya sobra. */
  function abrirLista(id: string) {
    setSelectedListId(id)
    setBusqueda('')
  }

  return {
    lists: listasOrdenadas, allListItems, pendingByListId,
    selectedList, selectedItems,
    selectedListId, setSelectedListId,
    busqueda, setBusqueda, coincidencias, abrirLista, historialItems,
    listSheetOpen, setListSheetOpen,
    itemSheetOpen, setItemSheetOpen,
    editingList, editingItem, itemsDeListaEditada,
    listMode, itemMode,
    listSheetKey, itemSheetKey,
    vista, cambiarVista, loQueFalta, destino, setDestino, openAddItem, handleCreateEnDestino,
    movingItem, moveSheetOpen, openMoveItem, closeMoveItem, handleMoveItem,
    openCreateList, openEditList, openEditItem,
    createList, updateList, handleDeleteList,
    handleCreateItem, updateListItem, deleteListItem,
    toggleListItem,
    setListItemQuantity,
  }
}
