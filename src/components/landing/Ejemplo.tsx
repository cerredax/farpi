'use client'

import Image from 'next/image'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { ZoomIn } from 'lucide-react'
import { BottomSheet } from '@/components/ui/BottomSheet'
import capturaInicio from '../../../public/capturas/inicio.png'
import capturaListas from '../../../public/capturas/listas.png'
import capturaCalendario from '../../../public/capturas/calendario.png'
import type { TextosPortada } from './textos'

// Las tres capturas tienen el mismo formato. Al cambiar de pantalla se mantiene
// el sitio de los controles y se lee el ejemplo junto a la imagen que lo explica.
const pantallas = {
  inicio: capturaInicio,
  listas: capturaListas,
  calendario: capturaCalendario,
}

export function Ejemplo({ textos }: { textos: TextosPortada['capturas'] }) {
  const [vista, setVista] = useState<keyof typeof pantallas>('inicio')
  const [ampliada, setAmpliada] = useState(false)
  const disparador = useRef<HTMLButtonElement>(null)
  const actual = textos[vista]

  function ampliar(evento: MouseEvent<HTMLButtonElement>) {
    disparador.current = evento.currentTarget
    setAmpliada(true)
  }

  // Al volver con Atrás, el navegador termina de restaurar el ancla después
  // de cerrar el panel. Solo recuperamos el foco si lo ha dejado en el cuerpo.
  useEffect(() => {
    if (ampliada || !disparador.current) return
    const turno = requestAnimationFrame(() => {
      if (document.activeElement === document.body) {
        disparador.current?.focus({ preventScroll: true })
      }
    })
    return () => cancelAnimationFrame(turno)
  }, [ampliada])

  return (
    <>
      <figure id="asi-se-ve" className="mx-auto flex w-full max-w-[26rem] scroll-mt-3 flex-col gap-3 rounded-[2rem] bg-primary-line p-3 sm:p-5 lg:mx-0">
        <div className="flex items-center justify-between px-2 text-sm font-bold text-primary-deepest">
          <span>{textos.vistaPrevia}</span>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={ampliar}
            className="inline-flex min-h-11 items-center gap-1.5 px-1 hover:underline"
          >
            <ZoomIn size={18} aria-hidden />{textos.ampliar}
          </button>
        </div>
        <div role="group" aria-label={textos.titulo} className="grid grid-cols-3 gap-1 rounded-2xl bg-primary-tint p-1">
          {(['inicio', 'listas', 'calendario'] as const).map(clave => (
            <button
              key={clave}
              type="button"
              aria-pressed={vista === clave}
              onClick={() => setVista(clave)}
              className="min-h-11 rounded-xl text-sm font-bold text-primary-deepest hover:bg-white aria-pressed:bg-primary-strong aria-pressed:text-white"
            >
              {textos[clave].titulo}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`${textos.ampliar} · ${actual.titulo}`}
          onClick={ampliar}
          className="mx-auto w-full max-w-[360px] cursor-zoom-in rounded-[1.5rem] shadow-[0_12px_30px_-12px_rgba(37,37,37,0.28)] lg:max-w-[292px] lg:[@media(max-height:900px)]:order-1 xl:max-w-[320px]"
        >
          <Image
            src={pantallas[vista]}
            alt={actual.alt}
            sizes="(min-width: 1280px) 320px, (min-width: 1024px) 292px, (min-width: 480px) 360px, calc(100vw - 64px)"
            quality={90}
            loading="eager"
            fetchPriority={vista === 'inicio' ? 'high' : 'auto'}
            className="h-auto w-full rounded-[1.5rem]"
          />
        </button>
        <figcaption aria-live="polite" className="mx-auto max-w-sm px-1 text-center text-sm leading-relaxed text-primary-deepest">
          {actual.texto}
        </figcaption>
      </figure>
      <BottomSheet
        open={ampliada}
        title={`${actual.titulo} · ${textos.ampliada}`}
        onClose={() => setAmpliada(false)}
      >
        {ampliada && (
          <div
            role="region"
            aria-label={actual.titulo}
            tabIndex={0}
            className="max-h-[72dvh] overflow-auto overscroll-contain focus-visible:outline-offset-[-2px]"
          >
            <Image
              src={pantallas[vista]}
              alt={actual.alt}
              sizes="(min-width: 480px) and (max-width: 767px) 100vw, 480px"
              quality={90}
              className="h-auto w-full min-w-[480px]"
            />
          </div>
        )}
      </BottomSheet>
    </>
  )
}
