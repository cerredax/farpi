'use client'

import { useId, useState } from 'react'
import { Check } from 'lucide-react'
import { BottomSheet } from '@/components/ui/BottomSheet'
import { SheetFooter } from '@/components/ui/SheetFooter'
import { useStore } from '@/lib/store-context'
import {
  CATEGORIAS_DE_COPIA, construirExportacion, datosDeLasCategorias, nombreDeArchivo, resumenDeExportacion,
  type CategoriaDeCopia,
} from '@/lib/export'
import { cifrarCopia, LONGITUD_MINIMA_DE_CLAVE, problemaDeClave } from '@/lib/copia-cifrada'
import { useT } from '@/lib/i18n/contexto'

type Modo = 'cifrada' | 'plana'

/**
 * Una casilla o una opción con la fila entera para tocar. La casilla de verdad
 * cubre toda la fila, transparente —así mide lo que la fila, 44 px, y el lector de
 * pantalla la lee con su texto—, y la marca que se ve se pinta aparte.
 */
function Opcion({ tipo, marcada, onCambiar, children }: {
  tipo: 'checkbox' | 'radio'
  marcada: boolean
  onCambiar: () => void
  children: React.ReactNode
}) {
  return (
    <label className="relative flex min-h-11 items-center gap-3 px-1 text-sm text-ink">
      <input
        type={tipo}
        name={tipo === 'radio' ? 'modo-copia' : undefined}
        checked={marcada}
        onChange={onCambiar}
        className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
      <span
        aria-hidden="true"
        className={`flex h-5 w-5 flex-shrink-0 items-center justify-center border-2 peer-focus-visible:ring-2 peer-focus-visible:ring-primary-strong peer-focus-visible:ring-offset-2 ${
          tipo === 'radio' ? 'rounded-full' : 'rounded-md'
        } ${marcada ? 'border-primary-strong bg-primary-strong text-white' : 'border-line-strong bg-white'}`}
      >
        {marcada && (tipo === 'radio' ? <span className="h-2 w-2 rounded-full bg-white" /> : <Check size={14} strokeWidth={3} />)}
      </span>
      {children}
    </label>
  )
}

/**
 * Qué lleva la copia y cómo se guarda (27-12-2026).
 *
 * **Cifrada por defecto.** Hasta esta fecha la copia era un JSON sin cifrar con
 * DNI, informes médicos y fechas de nacimiento dentro, y la razón era buena —una
 * contraseña que se olvida convierte la copia en nada— pero dejaba el peor caso
 * para el día en que el archivo acaba en una nube sincronizada o en un pendrive.
 * Ahora se cifra con una clave que se elige aquí (`copia-cifrada.ts`) y que no
 * toca ningún servidor; sin cifrar sigue existiendo, pero hay que pedirlo, y se
 * dice dónde acaba el archivo.
 *
 * Antes de descargar se ve el recuento de lo elegido, y que los documentos son
 * fichas y no archivos.
 */
export function BackupSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useT().ajustes.copia
  const idClave = useId()
  const idRepetida = useId()
  const {
    family, members, invites, kids, allEvents, tasks, lists, allListItems,
    meals, notes, fixedEntries, budgets, expenses, quotes, documents,
  } = useStore()

  const [categorias, setCategorias] = useState<CategoriaDeCopia[]>([...CATEGORIAS_DE_COPIA])
  const [modo, setModo] = useState<Modo>('cifrada')
  const [clave, setClave] = useState('')
  const [repetida, setRepetida] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [trabajando, setTrabajando] = useState(false)
  const [hecho, setHecho] = useState(false)

  const todos = {
    family, members, invites, kids,
    events: allEvents, tasks, lists,
    listItems: allListItems, meals, notes,
    fixedEntries, budgets, expenses, quotes, documents,
  }
  const elegidos = datosDeLasCategorias(todos, categorias)
  const resumen = resumenDeExportacion(elegidos, c.resumen) || c.soloPersonas

  function alternar(categoria: CategoriaDeCopia) {
    setHecho(false)
    setCategorias(antes => antes.includes(categoria) ? antes.filter(x => x !== categoria) : [...antes, categoria])
  }

  async function descargar(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setHecho(false)
    if (modo === 'cifrada') {
      const problema = problemaDeClave(clave, repetida)
      if (problema === 'corta') return setError(c.claveCorta(LONGITUD_MINIMA_DE_CLAVE))
      if (problema === 'no-coincide') return setError(c.claveNoCoincide)
    }
    setTrabajando(true)
    try {
      const json = JSON.stringify(construirExportacion(todos, new Date(), categorias), null, 2)
      const contenido = modo === 'cifrada' ? await cifrarCopia(json, clave) : json
      const url = URL.createObjectURL(new Blob([contenido], { type: 'application/json' }))
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = nombreDeArchivo(family.name, new Date(), modo === 'cifrada')
      enlace.click()
      // El blob se libera, pero **no en este mismo tick**: Chromium aguanta que la
      // URL desaparezca justo después del click y Safari puede cancelar la descarga
      // porque todavía no había ido a leerla.
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
      // La clave no se queda en memoria más de lo necesario.
      setClave('')
      setRepetida('')
      setHecho(true)
    } catch {
      setError(c.noSePreparo)
    } finally {
      setTrabajando(false)
    }
  }

  return (
    <BottomSheet
      open={open}
      title={c.titulo}
      onClose={onClose}
      footer={
        <SheetFooter
          form="backup-form"
          disabled={trabajando}
          submitLabel={trabajando ? c.cifrando : modo === 'cifrada' ? c.descargarCifrada : c.descargarSinCifrar}
          error={error}
        />
      }
    >
      <form id="backup-form" onSubmit={descargar} className="space-y-5 px-5 pb-2 pt-1">
        <fieldset className="space-y-1">
          <legend className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">{c.queLleva}</legend>
          <p className="px-1 text-xs leading-relaxed text-muted">{c.siempre}</p>
          {CATEGORIAS_DE_COPIA.map(cat => (
            <Opcion key={cat} tipo="checkbox" marcada={categorias.includes(cat)} onCambiar={() => alternar(cat)}>
              {c.categorias[cat]}
            </Opcion>
          ))}
          <p className="px-1 pt-1 text-xs font-semibold text-ink" data-resumen-copia>{resumen}</p>
          {categorias.includes('documentos') && (
            <p className="px-1 text-xs leading-relaxed text-muted">{c.fichasNoArchivos}</p>
          )}
        </fieldset>

        <fieldset className="space-y-1">
          <legend className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">{c.comoGuardarla}</legend>
          <Opcion tipo="radio" marcada={modo === 'cifrada'} onCambiar={() => { setModo('cifrada'); setError(null) }}>
            <span className="font-semibold">{c.cifrada}</span>
          </Opcion>
          {modo === 'cifrada' && (
            <div className="space-y-3 pb-2 pl-9">
              <p className="text-xs leading-relaxed text-muted">{c.cifradaDetalle}</p>
              <div className="space-y-1">
                <label htmlFor={idClave} className="block text-xs font-semibold text-ink">{c.clave}</label>
                <input
                  id={idClave}
                  type="password"
                  autoComplete="new-password"
                  value={clave}
                  onChange={e => { setClave(e.target.value); setError(null) }}
                  className="field-input"
                />
                <p className="text-[11px] text-muted">{c.claveMinimo(LONGITUD_MINIMA_DE_CLAVE)}</p>
              </div>
              <div className="space-y-1">
                <label htmlFor={idRepetida} className="block text-xs font-semibold text-ink">{c.repetirClave}</label>
                <input
                  id={idRepetida}
                  type="password"
                  autoComplete="new-password"
                  value={repetida}
                  onChange={e => { setRepetida(e.target.value); setError(null) }}
                  className="field-input"
                />
              </div>
              <p className="text-xs leading-relaxed text-muted">{c.apuntala}</p>
            </div>
          )}
          <Opcion tipo="radio" marcada={modo === 'plana'} onCambiar={() => { setModo('plana'); setError(null) }}>
            <span className="font-semibold">{c.sinCifrarOpcion}</span>
          </Opcion>
          {modo === 'plana' && (
            <p className="pb-2 pl-9 text-xs leading-relaxed text-danger-strong">{c.sinCifrarDetalle}</p>
          )}
        </fieldset>

        {hecho && <p className="text-xs font-semibold text-primary-strong" role="status">{c.descargada}</p>}
      </form>
    </BottomSheet>
  )
}
