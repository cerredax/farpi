import { defineConfig, devices } from '@playwright/test'

const PORT = 3100

// Forzamos modo demo (sin Supabase) para que el smoke sea determinista y no
// dependa de credenciales reales. Next no sobreescribe variables ya presentes
// en el entorno, así que estos placeholders ganan sobre .env.local.
// 'your-supabase-project-url' lo reconocen como demo tanto el cliente
// (src/lib/supabase/client.ts) como el proxy (src/lib/supabase/middleware.ts).
const DEMO_ENV = {
  NEXT_PUBLIC_DEMO_FIJA: '1',
  NEXT_PUBLIC_SUPABASE_URL: 'your-supabase-project-url',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'your-anon-key',
}

// Los tests de `e2e/unit` prueban funciones puras (fechas, recurrencia,
// selectores, validadores) y no tocan el navegador ni la app, así que no
// necesitan levantar el servidor. Cuando la ejecución se limita a ellos
// (`npm run test:unit`), nos ahorramos arrancarlo: pasa de ~15 s a ~2 s.
const SOLO_UNITARIOS = process.argv.slice(2).some(arg => arg.includes('e2e/unit'))

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    channel: process.env.FARPI_CANAL,
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: SOLO_UNITARIOS ? undefined : {
    command: `npm run dev -- --port ${PORT}`,
    url: `http://localhost:${PORT}/auth/login`,
    // Nunca se reutiliza un servidor que ya esté en el puerto: no se sabe con qué
    // entorno arrancó. Uno sin DEMO_ENV crea la demo con la fecha de hoy en vez de
    // esperar a la que siembra cada test, y la suite da fallos que no son de la app.
    // Con el puerto ocupado, Playwright se niega a empezar y lo dice.
    reuseExistingServer: false,
    timeout: 120_000,
    env: DEMO_ENV,
  },
})
