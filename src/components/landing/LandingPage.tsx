import Image from 'next/image'
import Link from 'next/link'
import { Fraunces } from 'next/font/google'
import { ArrowDown, ArrowRight, ChevronDown, Smartphone } from 'lucide-react'
import { AuthCard } from '@/components/auth/AuthCard'
import { Garantias } from '@/components/ui/Garantias'
import { DayIllustration } from '@/components/home/DayIllustration'
import { getDayPeriodEnMadrid } from '@/lib/date-utils'
import { PLAY_STORE_PUBLICADA, PLAY_STORE_URL } from '@/lib/constants'
import { Ejemplo } from './Ejemplo'
import { PORTADA_ES, type TextosPortada } from './textos'

const CONTACT = 'cerredax@gmail.com'
const fraunces = Fraunces({ subsets: ['latin'], axes: ['opsz'], variable: '--font-fraunces' })
const SERIF = 'font-[family-name:var(--font-fraunces)]'
const TITULO = `${SERIF} text-3xl font-medium leading-[1.14] tracking-[-0.02em] lg:text-[2.5rem]`
const REGISTRO = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-primary-strong px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-primary-deep min-[390px]:px-5 min-[390px]:text-base'
const DESPLEGAR = 'group flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-bold [&::-webkit-details-marker]:hidden'

function conMarca(texto: string) {
  return texto.split(/(Farpi)/).map((trozo, i) =>
    trozo === 'Farpi' ? <span key={i} className="font-bold text-ink">Farpi</span> : trozo
  )
}

export function LandingPage({ textos: t = PORTADA_ES }: { textos?: TextosPortada }) {
  const tramo = getDayPeriodEnMadrid()

  return (
    <div lang={t.idioma} className={`${fraunces.variable} min-h-dvh bg-canvas text-ink`}>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <Link href="/" className="flex min-h-11 items-center gap-2.5" aria-label={t.irAlInicio}>
            <Image src="/app-icon.svg" width={40} height={40} alt="" aria-hidden className="h-10 w-10 rounded-2xl shadow-sm" />
            <span className="text-2xl font-black tracking-tight">Farpi</span>
          </Link>
          <Link href="/auth/login" className="inline-flex min-h-11 items-center rounded-xl border border-primary-strong px-5 text-sm font-bold text-primary-deepest hover:bg-primary-line">
            {t.acciones.entrar}
          </Link>
        </div>
      </header>

      <main>
        <section aria-labelledby="presentacion" className="mx-auto grid max-w-6xl gap-6 px-5 py-7 sm:px-8 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-center lg:gap-12 lg:py-8 xl:py-12">
          <div className="mx-auto w-full max-w-xl lg:mx-0">
            <div className="flex items-center gap-2 lg:gap-4">
              <h1 id="presentacion" className={`${SERIF} text-balance text-[clamp(1.875rem,9vw,2.5rem)] font-medium leading-[1.08] tracking-[-0.025em] sm:text-5xl xl:text-[3.5rem]`}>
                {t.titular}
              </h1>
              <DayIllustration period={tramo} className="h-16 w-16 shrink-0 sm:h-24 sm:w-24 lg:h-28 lg:w-28" />
            </div>
            <p className="mt-4 max-w-lg text-pretty text-base leading-relaxed text-muted sm:text-lg lg:mt-6 lg:text-xl">
              {conMarca(t.entradilla)}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 lg:mt-8">
              <a href="#entrar" className={REGISTRO}>
                {t.acciones.crear}<ArrowRight size={18} aria-hidden />
              </a>
              <a href="#asi-se-ve" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-primary-deepest lg:hidden">
                {t.acciones.ver}<ArrowDown size={16} aria-hidden />
              </a>
            </div>
            <Garantias className="mt-4 max-[389px]:gap-x-2 max-[389px]:text-[0.8125rem] lg:mt-6" />
          </div>
          <Ejemplo textos={t.capturas} />
        </section>

        <section id="entrar" className="scroll-mt-3 border-y border-line bg-white px-5 py-8 sm:px-8 lg:py-14">
          <div className="mx-auto max-w-[26rem]">
            <AuthCard modoInicial="signup" conGarantias={false} subtituloRegistro={t.registro.texto} />
            {PLAY_STORE_PUBLICADA && (
              <div className="mt-6 text-center">
                <p className="text-sm text-muted">{t.registro.instalacion}</p>
                <a href={PLAY_STORE_URL} rel="noopener" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-primary-deepest hover:underline">
                  <Smartphone size={17} aria-hidden />{t.disponiblePlay}
                </a>
              </div>
            )}
          </div>
        </section>

        <section id="por-que" className="mx-auto max-w-6xl px-5 py-10 sm:px-8 lg:py-16">
          <div className="grid gap-5 lg:grid-cols-2 lg:gap-16">
            <div>
              <h2 className={TITULO}>{t.historia.frase}</h2>
              <p className="mt-3 text-sm font-bold text-muted">{t.historia.autor}</p>
            </div>
            <details>
              <summary className={`${DESPLEGAR} text-primary-deepest lg:w-fit`}>
                {t.historia.leer}
                <ChevronDown size={20} aria-hidden className="shrink-0 group-open:rotate-180" />
              </summary>
              <div className={`${SERIF} mt-3 space-y-4 text-lg leading-relaxed`}>
                {t.historia.parrafos.map(parrafo => <p key={parrafo}>{conMarca(parrafo)}</p>)}
                <p>
                  {t.historia.sugerencias}{' '}
                  <a href={`mailto:${CONTACT}`} className="font-semibold text-primary-deepest underline underline-offset-[3px]">{CONTACT}</a>.
                </p>
              </div>
            </details>
          </div>
        </section>

        <section id="preguntas" className="mx-auto max-w-6xl px-5 pb-12 sm:px-8 lg:pb-16">
          <h2 className={TITULO}>{t.preguntas.titulo}</h2>
          <div className="mt-5 grid items-start lg:grid-cols-2 lg:gap-x-16">
            {t.preguntas.lista.map(({ pregunta, respuesta }) => (
              <details key={pregunta} className="border-t border-line-strong">
                <summary className={`${DESPLEGAR} py-4 text-base lg:text-lg`}>
                  {pregunta}
                  <ChevronDown size={20} aria-hidden className="shrink-0 text-primary-strong group-open:rotate-180" />
                </summary>
                <p className="pb-5 text-base leading-relaxed text-muted">{conMarca(respuesta)}</p>
              </details>
            ))}
          </div>
          <a href="#entrar" className={`${REGISTRO} mt-7`}>
            {t.acciones.crear}<ArrowRight size={18} aria-hidden />
          </a>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-7 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2.5">
            <Image src="/app-icon.svg" width={24} height={24} alt="" aria-hidden className="h-6 w-6 rounded-lg" />
            <p className="text-sm font-semibold text-muted">{t.pie.autor}</p>
          </div>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-6 text-sm font-bold text-muted">
            <Link href="/privacidad" className="inline-flex min-h-11 items-center hover:text-ink">{t.pie.privacidad}</Link>
            <Link href="/terminos" className="inline-flex min-h-11 items-center hover:text-ink">{t.pie.terminos}</Link>
            <Link href="/borrar-cuenta" className="inline-flex min-h-11 items-center hover:text-ink">{t.pie.borrarCuenta}</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
