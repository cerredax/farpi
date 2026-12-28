import assert from 'node:assert/strict'
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { chromium, devices } from '@playwright/test'

// Se usa la demo interactiva con la fecha de la semilla. Así las capturas
// incluyen el tiempo de Madrid y las mismas tareas que ve quien abre la app.
export const INSTANTE = new Date('2026-06-17T07:40:00Z')
export const PANTALLAS = [
  { ruta: '/home', nombre: 'inicio', espera: 'Reunión de vecinos' },
  { ruta: '/calendar', nombre: 'calendario', espera: 'Pediatra de Cris' },
  { ruta: '/lists', nombre: 'listas', espera: 'Bricolaje' },
  { ruta: '/tasks', nombre: 'tareas', espera: 'Dar la vitamina a Cris' },
  { ruta: '/meals', nombre: 'comidas', espera: 'Pollo al horno con patatas' },
  { ruta: '/finances', nombre: 'finanzas', espera: 'Compra semanal' },
  { ruta: '/notes', nombre: 'notas', espera: 'Wifi de casa' },
  { ruta: '/docs', nombre: 'documentos', espera: 'Seguro del coche' },
]

export async function conDemo(puerto, usar) {
  const base = `http://127.0.0.1:${puerto}`
  const servidor = spawn(process.execPath, [
    'node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', String(puerto),
  ], {
    cwd: new URL('../', import.meta.url),
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: 'your-supabase-project-url',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'your-anon-key',
      NEXT_PUBLIC_DEMO_FIJA: '0',
    },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let registro = ''
  for (const salida of [servidor.stdout, servidor.stderr]) {
    salida.on('data', datos => { registro = (registro + datos.toString()).slice(-6000) })
  }
  let falloServidor
  servidor.on('error', error => { falloServidor = error })

  let navegador
  try {
    for (let intento = 0; intento < 90; intento++) {
      if (falloServidor) throw falloServidor
      if (servidor.exitCode !== null) throw new Error(`Next terminó: ${registro}`)
      if (registro.includes('Ready') && await fetch(`${base}/auth/login`).then(r => r.ok, () => false)) break
      if (intento === 89) throw new Error(`Next no respondió: ${registro}`)
      await new Promise(resolve => setTimeout(resolve, 1000))
    }
    navegador = await chromium.launch({ channel: process.env.FARPI_CANAL })
    await usar(navegador, base)
  } finally {
    try {
      await navegador?.close()
    } finally {
      if (servidor.pid && servidor.exitCode === null) {
        if (process.platform === 'win32') {
          await promisify(execFile)('taskkill', ['/pid', String(servidor.pid), '/T', '/F'], { windowsHide: true })
        } else servidor.kill('SIGTERM')
      }
    }
  }
}

export async function fotografiar(navegador, base, formato, pantallas = PANTALLAS) {
  const contexto = await navegador.newContext({
    ...devices['Pixel 7'],
    viewport: { width: formato.ancho, height: formato.alto },
    deviceScaleFactor: formato.escala,
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    colorScheme: 'light',
    reducedMotion: 'reduce',
  })
  try {
    await contexto.clock.setFixedTime(INSTANTE)
    await contexto.route('**/*', ruta => new URL(ruta.request().url()).origin === base ? ruta.continue() : ruta.abort())
    const pagina = await contexto.newPage()
    const errores = []
    pagina.on('pageerror', error => errores.push(error.message))
    pagina.on('console', mensaje => {
      if (mensaje.type() === 'error') errores.push(mensaje.text())
    })
    const fotos = []
    for (const pantalla of pantallas) {
      const respuesta = await pagina.goto(`${base}${pantalla.ruta}`)
      assert(respuesta?.ok(), `No se pudo abrir ${pantalla.ruta}`)
      await pagina.addStyleTag({ content: `
        nextjs-portal { display: none !important }
        ::-webkit-scrollbar { display: none }
        html { scrollbar-width: none }
        *, *::before, *::after { animation: none !important; transition: none !important }
      ` })
      const esperar = texto => pagina.getByText(texto).filter({ visible: true }).first().waitFor({ timeout: 30_000 })
      if (pantalla.nombre === 'inicio') {
        await pagina.locator('[data-ver-tiempo-de-hoy]').waitFor()
      }
      // El móvil abre en Semana. En la portada se enseña el mes, con el día elegido debajo.
      if (pantalla.nombre === 'calendario' && formato.ancho < 1024) {
        await pagina.locator('header button[aria-haspopup="menu"]').click()
        await pagina.getByRole('menuitemradio', { name: 'Mes', exact: true }).click()
      }
      if (pantalla.espera) await esperar(pantalla.espera)
      if (pantalla.nombre === 'semana') await pagina.locator('[data-tira-semana]').waitFor()
      if (pantalla.nombre === 'comidas' && formato.ancho < 1024) {
        await pagina.getByRole('button', { name: 'Esta semana' }).click()
        await esperar('Pollo al horno con patatas')
      }
      await pagina.evaluate(() => document.fonts.ready)
      await pagina.waitForTimeout(500)
      // Al elegir Mes, el calendario desplaza el detalle del día hasta la vista.
      // Para la foto se necesita también el título del mes y la primera semana.
      if (pantalla.nombre === 'calendario') {
        await pagina.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      }
      const cabe = await pagina.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)
      assert(cabe, `Desbordamiento en ${formato.nombre}/${pantalla.nombre}`)
      assert.equal(errores.length, 0, errores.join('\n'))
      fotos.push({ nombre: pantalla.nombre, imagen: await pagina.screenshot() })
      console.log(`${formato.nombre}/${pantalla.nombre}`)
    }
    return fotos
  } finally {
    await contexto.close()
  }
}
