import Image from 'next/image'
import { Garantias } from '@/components/ui/Garantias'
import { DayIllustration } from '@/components/home/DayIllustration'
import { getDayPeriodEnMadrid } from '@/lib/date-utils'
import { diccionario } from '@/lib/i18n'
import { idiomaDeLaPeticion } from '@/lib/i18n/servidor'

/** En móvil basta con la marca. En escritorio la bienvenida acompaña al formulario. */
export async function LoginHero() {
  const tramo = getDayPeriodEnMadrid()
  const t = diccionario(await idiomaDeLaPeticion()).acceso.hero

  return (
  <section className="flex flex-col px-6 py-4 sm:px-10 lg:min-h-dvh lg:px-14 lg:py-12 xl:px-20">
    <header className="flex items-center gap-3">
      <Image
        src="/app-icon.svg"
        width={40}
        height={40}
        alt=""
        aria-hidden
        priority
        className="h-10 w-10 rounded-2xl shadow-sm"
      />
      <div>
        <p className="text-lg font-black leading-none tracking-tight">Farpi</p>
        <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.18em] text-muted">{t.lemaDeMarca}</p>
      </div>
    </header>

    <div className="hidden flex-1 flex-col justify-center lg:flex">
      <div className="grid max-w-2xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6">
        <p className="text-4xl font-black leading-[1.08] tracking-tight xl:text-5xl">
          {t.titular}
        </p>

        <DayIllustration
          period={tramo}
          className="col-start-2 row-span-2 row-start-1 h-40 w-40 self-center"
        />

        <div className="col-start-1 row-start-2">
          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted">
            <span className="font-bold text-ink">Farpi</span> {t.parrafo}
          </p>

          <Garantias className="mt-5" />
        </div>
      </div>
    </div>
  </section>
  )
}
