import { AuthCard, type AuthMode } from '@/components/auth/AuthCard'
import { LoginHero } from './LoginHero'

export type { AuthMode }

/**
 * La pantalla de login: presentación a la izquierda y la tarjeta de acceso a la
 * derecha.
 *
 * Aquí ya no hay lógica de autenticación. Estuvo en este archivo hasta el
 * 01-09-2026, cuando la portada pública pasó a enseñar el mismo formulario y se
 * llevó todo a `components/auth/AuthCard.tsx`. Lo que queda es la maqueta, que
 * es lo único que esta pantalla tiene de propio.
 *
 * En móvil el formulario va justo debajo de la marca, tanto al entrar como
 * al crear una cuenta. El modo inicial solo decide qué pestaña se abre.
 */
export function LoginForm({ modoInicial }: { modoInicial: AuthMode }) {
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <div className="mx-auto grid min-h-dvh max-w-7xl grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,1fr)_420px] lg:grid-rows-1 xl:grid-cols-[minmax(0,1fr)_440px]">
        <LoginHero />

        <main className="flex items-start justify-center border-t border-line bg-white px-6 py-5 lg:items-center lg:border-l lg:border-t-0 lg:px-10 lg:py-8">
          <div className="w-full max-w-sm">
            <AuthCard modoInicial={modoInicial} tituloPrincipal />
          </div>
        </main>
      </div>
    </div>
  )
}
