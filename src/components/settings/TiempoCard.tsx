'use client'

import { useState } from 'react'
import { MapPin, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useT } from '@/lib/i18n/contexto'
import { PROVEEDOR_DEL_TIEMPO, type CiudadEncontrada, type LugarDelTiempo } from '@/lib/tiempo'
import { buscarCiudadesPorNombre } from '@/lib/tiempo-cliente'

interface TiempoCardProps {
  lugar: LugarDelTiempo | null
  /** Guarda la ciudad (o `null` para quitarla). `true` si se guardó; si no, el store ya enseña el motivo. */
  onChange: (lugar: LugarDelTiempo | null) => Promise<boolean>
  /**
   * Si quien mira puede tocarla. La ciudad vive en `families.weather_*`, así que
   * cambiarla es actualizar la familia y la policy solo deja hacerlo a un administrador.
   * Se sigue viendo —es la de la casa—, pero sin botones.
   */
  puedeCambiar?: boolean
}

/**
 * La ciudad cuyo tiempo enseña el calendario.
 *
 * Se elige **buscando por nombre y tocando un resultado**, no escribiendo coordenadas
 * ni a ciegas: dos ciudades pueden llamarse igual («San Sebastián» sale en tres
 * provincias) y cada resultado lleva debajo su provincia y país. La búsqueda se hace
 * al enviar y no letra a letra: son menos llamadas y a 390 px la lista no baila bajo
 * el teclado.
 *
 * Se guarda al tocar, sin botón de guardar, como las franjas de comida: la familia
 * entera la comparte y el cambio va a la base.
 */
export function TiempoCard({ lugar, onChange, puedeCambiar = true }: TiempoCardProps) {
  const ta = useT().ajustes
  const t = ta.tiempo
  const [cambiando, setCambiando] = useState(false)
  const [texto, setTexto] = useState('')
  const [buscando, setBuscando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [resultados, setResultados] = useState<CiudadEncontrada[] | null>(null)
  const [fallo, setFallo] = useState(false)

  // Sin ciudad el buscador está siempre a la vista: es lo único que hay que hacer aquí.
  const mostrarBuscador = puedeCambiar && (!lugar || cambiando)

  function cerrarBuscador() {
    setCambiando(false)
    setTexto('')
    setResultados(null)
    setFallo(false)
  }

  async function buscar(e: React.FormEvent) {
    e.preventDefault()
    setBuscando(true)
    setFallo(false)
    try {
      setResultados(await buscarCiudadesPorNombre(texto))
    } catch {
      setResultados(null)
      setFallo(true)
    } finally {
      setBuscando(false)
    }
  }

  async function elegir(ciudad: CiudadEncontrada) {
    if (guardando) return
    setGuardando(true)
    try {
      if (await onChange({ nombre: ciudad.nombre, lat: ciudad.lat, lon: ciudad.lon })) cerrarBuscador()
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Card padded={false}>
      <p className="px-4 pt-3 pb-2 text-xs text-muted">{t.explicacion}</p>

      <div className="border-t border-hairline">
        {lugar ? (
          <div className="px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
              <MapPin size={16} strokeWidth={2.2} className="flex-shrink-0 text-muted" aria-hidden />
              <span className="sr-only">{t.laCiudad}: </span>
              <span translate="no" className="min-w-0 truncate">{lugar.nombre}</span>
            </p>
            {puedeCambiar && !cambiando && (
              <div className="mt-2 flex flex-wrap gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setCambiando(true)}>
                  {t.cambiar}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => void onChange(null)}>
                  {t.quitar}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <p className="px-4 py-3 text-sm text-muted">{t.sinCiudad}</p>
        )}

        {mostrarBuscador && (
          <form onSubmit={buscar} className="flex gap-2 px-4 pb-3" role="search">
            <input
              type="search"
              value={texto}
              onChange={e => setTexto(e.target.value)}
              placeholder={t.escribe}
              aria-label={t.campo}
              required
              minLength={2}
              maxLength={60}
              autoComplete="off"
              enterKeyHint="search"
              className="field-input min-w-0 flex-1"
            />
            <Button type="submit" size="sm" disabled={buscando} className="flex-shrink-0">
              {buscando ? t.buscando : t.buscar}
            </Button>
            {cambiando && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={cerrarBuscador}
                aria-label={ta.cancelar}
                className="min-w-11 flex-shrink-0"
              >
                <X size={16} strokeWidth={2.4} aria-hidden />
              </Button>
            )}
          </form>
        )}

        {mostrarBuscador && fallo && (
          <p role="alert" className="px-4 pb-3 text-xs text-danger-strong">{t.noSePudoBuscar}</p>
        )}
        {mostrarBuscador && resultados && resultados.length === 0 && (
          <p role="status" className="px-4 pb-3 text-xs text-muted">{t.sinResultados}</p>
        )}
      </div>

      {mostrarBuscador && resultados && resultados.length > 0 && (
        <ul className="border-t border-hairline divide-y divide-hairline">
          {resultados.map(c => (
            <li key={`${c.nombre}|${c.zona}|${c.lat}|${c.lon}`}>
              <button
                type="button"
                onClick={() => void elegir(c)}
                disabled={guardando}
                className="flex min-h-11 w-full flex-col items-start justify-center px-4 py-2 text-left transition-colors hover:bg-canvas disabled:opacity-50"
              >
                <span translate="no" className="text-sm font-semibold text-ink">{c.nombre}</span>
                <span translate="no" className="text-xs text-muted">{c.zona}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* La licencia pide decir de dónde sale el dato. Una frase con un enlace dentro (el
          caso `display: inline` que la WCAG 2.5.8 deja fuera del mínimo de 24 px). */}
      <p className="border-t border-hairline px-4 py-2.5 text-[11px] leading-snug text-muted">
        {t.datosAntes}
        <a
          href={PROVEEDOR_DEL_TIEMPO.url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline"
        >
          {PROVEEDOR_DEL_TIEMPO.nombre}
        </a>
        {t.datosDespues}
      </p>
    </Card>
  )
}
