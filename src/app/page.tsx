import type { Metadata, ResolvingMetadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { IS_DEMO_MODE } from '@/lib/supabase/env'
import { LandingPage } from '@/components/landing/LandingPage'
import { PLAY_STORE_URL } from '@/lib/constants'

const PORTADA = 'https://www.farpi.app/'
const TITULO = 'Farpi: app para organizar la familia · agenda, tareas y compra'
const DESCRIPCION = 'Farpi es la app gratuita y privada para organizar tu familia: calendario, tareas, lista de la compra, comidas, gastos y documentos, todo compartido.'

export async function generateMetadata(_: unknown, padre: ResolvingMetadata): Promise<Metadata> {
  const { openGraph, twitter } = await padre
  return {
    title: { absolute: TITULO },
    description: DESCRIPCION,
    alternates: { canonical: PORTADA },
    // Next reemplaza estos bloques enteros. Conservamos las imágenes del layout.
    openGraph: { ...openGraph, title: TITULO, description: DESCRIPCION },
    twitter: { ...twitter, title: TITULO, description: DESCRIPCION },
  }
}

const DATOS_ESTRUCTURADOS = [
  {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Farpi',
    url: PORTADA,
    logo: new URL('/app-icon.svg', PORTADA).href,
    sameAs: [PLAY_STORE_URL],
  },
  {
    '@context': 'https://schema.org',
    '@type': 'MobileApplication',
    name: 'Farpi',
    operatingSystem: 'Android',
    applicationCategory: 'ProductivityApplication',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    url: PLAY_STORE_URL,
    description: DESCRIPCION,
  },
]

export default async function RootPage() {
  if (!IS_DEMO_MODE) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (user) redirect('/home')
  }

  return (
    <>
      {DATOS_ESTRUCTURADOS.map(datos => (
        <script
          key={datos['@type']}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(datos).replace(/</g, '\\u003c') }}
        />
      ))}
      <LandingPage />
    </>
  )
}
