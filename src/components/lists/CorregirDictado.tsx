'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { nombresDictados } from '@/lib/dictado'
import { useT } from '@/lib/i18n/contexto'

export function CorregirDictado({ productos, guardando, onCorregir }: {
  productos: string[]
  guardando: boolean
  onCorregir: (productos: string[]) => void
}) {
  const t = useT().listas.dictado
  const [borrador, setBorrador] = useState<string | null>(null)

  if (borrador === null) {
    return (
      <Button type="button" variant="secondary" disabled={guardando} onClick={() => setBorrador(productos.join('\n'))} className="min-h-11">
        {t.corregirProductos}
      </Button>
    )
  }

  const corregidos = nombresDictados(borrador.split('\n'))
  return (
    <div className="space-y-2">
      <label className="block space-y-1">
        <span className="field-label">{t.productoPorLinea}</span>
        <textarea className="field-input w-full" rows={4} value={borrador} disabled={guardando}
          onChange={evento => setBorrador(evento.target.value)} />
      </label>
      <Button type="button" variant="secondary" disabled={guardando || corregidos.length === 0} className="min-h-11"
        onClick={() => {
          onCorregir(corregidos)
          setBorrador(null)
        }}>
        {t.aplicarCorreccion}
      </Button>
    </div>
  )
}
