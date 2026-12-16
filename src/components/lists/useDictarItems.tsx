'use client'

import { useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useDictado } from '@/hooks/useDictado'
import { destinoDeLista, productosParaDictado, separarItems } from '@/lib/dictado'
import { useT } from '@/lib/i18n/contexto'
import { useStore } from '@/lib/store-context'
import { CorregirDictado } from './CorregirDictado'

interface ProductoDictado {
  texto: string
  /** Sin elegir, ID de un producto o `null` para añadirlo como nuevo. */
  elegido?: string | null
}

interface Propuesta {
  items: ProductoDictado[]
  listaId: string
}

export function useDictarItems(listaPorDefecto?: string, onGuardado?: () => void) {
  const { lists, allListItems, createListItem, reabrirItemDeLista } = useStore()
  const [propuesta, setPropuesta] = useState<Propuesta | null>(null)
  const enviando = useRef(false)
  const [guardando, setGuardando] = useState(false)

  function preparar(texto: string) {
    const { frase, listaId } = destinoDeLista(texto, lists)
    const destino = listaId ?? listaPorDefecto
    const nombres = allListItems.filter(item => item.list_id === destino).map(item => item.text)
    const items = separarItems(frase, nombres).map(texto => ({ texto }))
    setPropuesta(destino && items.length > 0 ? { items, listaId: destino } : null)
  }

  const dictado = useDictado(preparar, 'lista')

  const lista = propuesta && lists.find(l => l.id === propuesta.listaId)
  const catalogo = lista ? allListItems.filter(item => item.list_id === lista.id) : []
  const items = propuesta?.items.map(fila => {
    const { exacto, parecidos } = productosParaDictado(fila.texto, catalogo)
    const item = fila.elegido ? catalogo.find(i => i.id === fila.elegido) : exacto
    const nuevo = !item && (fila.elegido === null || (fila.elegido === undefined && parecidos.length === 0))
    return { texto: fila.texto, item, nuevo, exacto, parecidos }
  }) ?? []
  const resuelta = !!lista && items.every(fila => fila.item || fila.nuevo)
  const porAñadir = items.filter(fila => fila.nuevo || fila.item?.completed).length

  function elegir(texto: string, elegido: string | null | undefined) {
    if (enviando.current) return
    setPropuesta(actual => actual && {
      ...actual,
      items: actual.items.map(fila => fila.texto === texto ? { ...fila, elegido } : fila),
    })
  }

  function corregir(nombres: string[]) {
    if (enviando.current) return
    setPropuesta(actual => {
      if (!actual) return null
      const porNombre = new Map(actual.items.map(fila => [fila.texto, fila]))
      return { ...actual, items: nombres.map(texto => porNombre.get(texto) ?? { texto }) }
    })
  }

  async function confirmar() {
    if (!propuesta || !resuelta || enviando.current) return
    enviando.current = true
    setGuardando(true)
    try {
      for (const [i, fila] of items.entries()) {
        const guardado = fila.item
          ? (!fila.item.completed || await reabrirItemDeLista(fila.item.id, propuesta.listaId))
          : await createListItem(propuesta.listaId, { text: fila.texto })
        if (!guardado) {
          // Reintentar solo lo pendiente: lo ya guardado no se duplica.
          setPropuesta({ ...propuesta, items: propuesta.items.slice(i) })
          return
        }
      }
      setPropuesta(null)
      onGuardado?.()
    } finally {
      enviando.current = false
      setGuardando(false)
    }
  }

  function descartar() {
    if (enviando.current) return
    dictado.cancelar()
    setPropuesta(null)
  }

  return { dictado, propuesta, lista, catalogo, items, resuelta, porAñadir, elegir, corregir, confirmar, guardando, descartar }
}

export function PropuestaDeItems({ dictado, conAcciones = true }: {
  dictado: ReturnType<typeof useDictarItems>
  conAcciones?: boolean
}) {
  const t = useT().listas.dictado
  const { propuesta, lista, catalogo, items, resuelta, porAñadir, elegir, corregir, guardando } = dictado
  if (!propuesta) return null

  return (
    <div className="space-y-2 rounded-xl border border-line bg-canvas p-3" role="group" aria-live="polite">
      <p className="text-xs font-semibold text-ink">
        {!lista ? t.listaNoDisponible : !resuelta ? t.revisar(lista.name)
          : porAñadir > 0 ? t.seAnadiran(porAñadir, lista.name) : t.todoPendiente(lista.name)}
      </p>
      <CorregirDictado key={propuesta.items.map(fila => fila.texto).join('\n')}
        productos={propuesta.items.map(fila => fila.texto)} guardando={guardando} onCorregir={corregir} />
      <ul className="space-y-2 text-sm text-ink">
        {items.map(({ texto, item, nuevo, exacto, parecidos }) => (
          <li key={texto} className="min-w-0">
            {!exacto && (catalogo.length > 0 || !nuevo) ? (
              <label className="block space-y-1">
                <span className="block wrap-anywhere">{t.elegirPara(texto)}</span>
                <select
                  className="field-input w-full min-w-0"
                  value={item?.id ?? (nuevo ? 'nuevo' : '')}
                  disabled={guardando}
                  onChange={evento => {
                    const valor = evento.target.value
                    elegir(texto, valor === 'nuevo' ? null : valor || undefined)
                  }}
                >
                  <option value="" disabled>{t.elegirProducto}</option>
                  {parecidos.map(producto => <option value={producto.id} key={producto.id}>{producto.text}</option>)}
                  <option value="nuevo">{t.anadirComoNuevo(texto)}</option>
                  <optgroup label={t.productosDeLaLista}>
                    {catalogo.filter(producto => !parecidos.includes(producto)).map(producto => (
                      <option value={producto.id} key={producto.id}>{producto.text}</option>
                    ))}
                  </optgroup>
                </select>
                {item && <span className="block text-xs text-muted">{item.completed ? t.vuelveAHacerFalta : t.yaPendiente}</span>}
              </label>
            ) : (
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="min-w-0 font-semibold wrap-anywhere">{item?.text ?? texto}</span>
                <span className="text-xs text-muted">
                  {item ? (item.completed ? t.vuelveAHacerFalta : t.yaPendiente) : t.nuevo}
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>
      {conAcciones && <AccionesDeDictado dictado={dictado} />}
    </div>
  )
}

export function AccionesDeDictado({ dictado }: { dictado: ReturnType<typeof useDictarItems> }) {
  const t = useT().listas.dictado
  const { resuelta, porAñadir, confirmar, guardando, descartar } = dictado
  const etiqueta = !resuelta ? t.confirmar : porAñadir > 0 ? t.anadirN(porAñadir) : t.listo

  return (
    <div className="flex gap-2">
      <Button type="button" onClick={confirmar} disabled={guardando || !resuelta} className="min-h-11 flex-1">
        {etiqueta}
      </Button>
      <Button type="button" variant="ghost" onClick={descartar} disabled={guardando} className="min-h-11">{t.descartar}</Button>
    </div>
  )
}
