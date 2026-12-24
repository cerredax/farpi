'use client'

import { useRef, useState } from 'react'
import { Mic } from 'lucide-react'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { BotonMicrofono, ErrorDeDictado } from '@/components/ui/BotonMicrofono'
import { Button } from '@/components/ui/Button'
import { useDictado } from '@/hooks/useDictado'
import { productosEnTodasLasListas, separarItems } from '@/lib/dictado'
import { useT } from '@/lib/i18n/contexto'
import { useStore } from '@/lib/store-context'
import { CorregirDictado } from './CorregirDictado'

interface FilaDictada {
  texto: string
  elegido?: string | null
  /** Sin elegir, ID de la lista o `null` si se ha decidido omitir. */
  listaNuevaId?: string | null
}

export function DictadoDeListas() {
  const { lists, allListItems, createListItem, reabrirItemDeLista } = useStore()
  const t = useT().listas.dictado
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')
  const [filas, setFilas] = useState<FilaDictada[]>([])
  const [guardando, setGuardando] = useState(false)
  const enviando = useRef(false)
  const nombres = new Map(lists.map(lista => [lista.id, lista.name]))
  const catalogo = allListItems.filter(item => nombres.has(item.list_id))

  function preparar(frase: string) {
    setFilas(separarItems(frase, catalogo.map(item => item.text)).map(texto => ({ texto })))
  }

  function corregir(nombres: string[]) {
    if (enviando.current) return
    setFilas(actual => {
      const porNombre = new Map(actual.map(fila => [fila.texto, fila]))
      return nombres.map(texto => porNombre.get(texto) ?? { texto })
    })
  }

  const dictado = useDictado(preparar, 'lista')
  const propuesta = filas.map(fila => {
    const { automatico, opciones } = productosEnTodasLasListas(fila.texto, catalogo)
    const listaNueva = fila.listaNuevaId ? nombres.get(fila.listaNuevaId) : undefined
    const item = listaNueva ? undefined
      : fila.elegido === undefined ? automatico : opciones.find(opcion => opcion.id === fila.elegido)
    return { ...fila, item, opciones, listaNueva }
  })
  const hayDecision = propuesta.some(fila => !fila.item && !fila.listaNueva && fila.elegido !== null && fila.opciones.length > 0)
  const pendientes = [...new Map(propuesta.filter(fila => fila.item?.completed || fila.listaNueva)
    .map(fila => [fila.item ? `existente:${fila.item.id}` : `nuevo:${fila.texto}`, fila])).values()]
  const haySeleccion = propuesta.some(fila => fila.item || fila.listaNueva)
  const sinLista = propuesta.filter(fila => !fila.opciones.length && fila.listaNuevaId === undefined).length
  const omitidos = propuesta.filter(fila => fila.elegido === null || fila.listaNuevaId === null).length

  function abrir() {
    setAbierto(true)
    if (dictado.soportado) dictado.iniciar()
  }

  function cerrar() {
    if (enviando.current) return
    dictado.cancelar()
    setFilas([])
    setTexto('')
    setAbierto(false)
  }

  async function confirmar() {
    if (enviando.current || hayDecision || !haySeleccion) return
    enviando.current = true
    setGuardando(true)
    try {
      for (const [indice, fila] of pendientes.entries()) {
        const guardado = fila.item
          ? await reabrirItemDeLista(fila.item.id, fila.item.list_id)
          : await createListItem(fila.listaNuevaId!, { text: fila.texto })
        if (!guardado) {
          setFilas(pendientes.slice(indice))
          return
        }
      }
    } finally {
      enviando.current = false
      setGuardando(false)
    }
    cerrar()
  }

  return (
    <>
      {/* **El micro va en la fila del buscador y el `+`** (24-12-2026), solo el icono: «Dictar productos» era un botón
          con texto en una fila propia. El nombre sigue en `aria-label` y `title`. */}
      <button
        type="button"
        onClick={abrir}
        aria-label={t.dictarProductos}
        title={t.dictarProductos}
        className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:bg-surface"
      >
        <Mic size={18} strokeWidth={2.2} aria-hidden />
      </button>
      <BottomSheet
        open={abierto}
        title={t.dictarProductos}
        onClose={cerrar}
        footer={propuesta.length > 0 && (
          <div className="space-y-2 px-5 pb-8 pt-3">
            <p className="text-sm text-muted" role="status">
              {[
                t.totalPorAnadir(pendientes.length),
                sinLista > 0 && t.sinLista(sinLista),
                omitidos > 0 && t.omitidos(omitidos),
              ].filter(Boolean).join(' · ')}
            </p>
            <div className="flex gap-2">
              <Button type="button" onClick={confirmar} disabled={guardando || hayDecision || !haySeleccion} className="min-h-11 flex-1">
                {pendientes.length ? t.anadirN(pendientes.length) : t.listo}
              </Button>
              <Button type="button" variant="ghost" onClick={cerrar} disabled={guardando} className="min-h-11">{t.descartar}</Button>
            </div>
          </div>
        )}
      >
        <div className="space-y-3 px-5 pb-4">
          {propuesta.length > 0 && (
            <CorregirDictado key={filas.map(fila => fila.texto).join('\n')}
              productos={filas.map(fila => fila.texto)} guardando={guardando} onCorregir={corregir} />
          )}
          {propuesta.length === 0 ? (
            <>
              <p className="text-sm text-muted">{t.buscarEnTodas}</p>
              <BotonMicrofono dictado={dictado} variante="grande" />
              <ErrorDeDictado dictado={dictado} />
              {(!dictado.soportado || dictado.error) && !dictado.escuchando && (
                <form className="space-y-3" onSubmit={evento => {
                  evento.preventDefault()
                  preparar(texto)
                }}>
                  <p className="text-sm text-muted">{t.escribirProductos}</p>
                  <label className="block space-y-1">
                    <span className="field-label">{t.productos}</span>
                    <textarea
                      className="field-input w-full"
                      value={texto}
                      placeholder={t.ejemploProductos}
                      onChange={evento => setTexto(evento.target.value)}
                      required
                    />
                  </label>
                  <Button type="submit" className="min-h-11" fullWidth>{t.revisarProductos}</Button>
                </form>
              )}
            </>
          ) : (
            <ul className="space-y-2" aria-live="polite">
              {propuesta.map(fila => (
                <li key={fila.texto} className="space-y-1 rounded-xl border border-line bg-canvas p-3 text-sm text-ink">
                  {!fila.opciones.length || fila.listaNueva ? (
                    <label className="block space-y-1">
                      <span className="block font-semibold wrap-anywhere">{t.listaParaNuevo(fila.texto)}</span>
                      <select
                        className="field-input w-full"
                        value={fila.listaNuevaId === null ? 'omitir' : fila.listaNueva ? fila.listaNuevaId ?? '' : ''}
                        disabled={guardando}
                        onChange={evento => {
                          const valor = evento.target.value
                          const listaNuevaId = valor === 'omitir' ? null : valor || undefined
                          setFilas(actual => actual.map(entrada => entrada.texto === fila.texto
                            ? { ...entrada, listaNuevaId } : entrada))
                        }}
                      >
                        <option value="" disabled>{t.elegirLista}</option>
                        {lists.map(lista => <option key={lista.id} value={lista.id}>{lista.name}</option>)}
                        <option value="omitir">{t.omitirProducto}</option>
                      </select>
                    </label>
                  ) : (fila.elegido !== undefined || fila.opciones.length > 1 || !fila.item) ? (
                    <label className="block space-y-1">
                      <span className="block font-semibold wrap-anywhere">{t.elegirPara(fila.texto)}</span>
                      <select
                        className="field-input w-full"
                        value={fila.elegido === null ? 'omitir' : fila.item?.id ?? ''}
                        disabled={guardando}
                        onChange={evento => {
                          const valor = evento.target.value
                          setFilas(actual => actual.map(entrada => entrada.texto === fila.texto
                            ? { ...entrada, elegido: valor === 'omitir' ? null : valor }
                            : entrada))
                        }}
                      >
                        <option value="" disabled>{t.elegirProducto}</option>
                        {fila.opciones.map(item => (
                          <option key={item.id} value={item.id}>{t.productoEnLista(item.text, nombres.get(item.list_id)!)}</option>
                        ))}
                        <option value="omitir">{t.omitirProducto}</option>
                      </select>
                    </label>
                  ) : (
                    <p className="font-semibold wrap-anywhere">{fila.item?.text ?? fila.texto}</p>
                  )}
                  {fila.item && (
                    <p className="text-xs text-muted wrap-anywhere">
                      {nombres.get(fila.item.list_id)} · {fila.item.completed ? t.vuelveAHacerFalta : t.yaPendiente}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </BottomSheet>
    </>
  )
}
