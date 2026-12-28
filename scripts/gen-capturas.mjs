/**
 * Capturas de la portada y del manifiesto, más la imagen para compartir.
 * Ejecutar: node scripts/gen-capturas.mjs
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { conDemo, fotografiar, PANTALLAS } from './capturas-demo.mjs'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SALIDA = path.join(RAIZ, 'public', 'capturas')

/**
 * La imagen que se ve cuando alguien manda el enlace de Farpi por WhatsApp,
 * Telegram o cualquier sitio que lea las etiquetas `og:`. Sin ella el enlace
 * viaja pelado, y esta app se comparte por ahí y no por un buscador.
 *
 * Se compone en el propio navegador —una página suelta con `setContent`, la
 * captura de Inicio incrustada en base64 y la Nunito de siempre— y se
 * fotografía a 1200×630, que es lo que esperan todos. Los colores van en
 * literal porque aquí no llega `globals.css`: si cambia la paleta, hay que
 * cambiarlos también.
 */
async function componerOg(navegador, base) {
  const captura = await readFile(path.join(SALIDA, 'inicio.png'))
  const icono = await readFile(path.join(RAIZ, 'public', 'icon-192.png'))

  // Contexto propio: el de las capturas es un móvil a 3x, y esto no es ni lo
  // uno ni lo otro. **1200×630 clavados y sin retina**, que es la medida que
  // esperan WhatsApp, Telegram y los demás; a 3x pesaba el triple para una
  // miniatura que ninguno enseña por encima de 400 px de ancho.
  const contexto = await navegador.newContext({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
    locale: 'es-ES',
  })

  // Reutiliza la Nunito que sirve Next, sin depender de una descarga externa.
  const app = await contexto.newPage()
  await app.goto(`${base}/home`)
  await app.locator('main').waitFor()
  const fuentes = await app.evaluate(() => Array.from(document.styleSheets)
    .flatMap(hoja => Array.from(hoja.cssRules))
    .filter(regla => regla.type === CSSRule.FONT_FACE_RULE)
    .map(regla => regla.cssText).join('\n'))
  const familia = await app.evaluate(() => getComputedStyle(document.body).fontFamily)
  await app.close()
  // La composición vive en una página sin React ni las hojas de estilo de la app.
  const pagina = await contexto.newPage()
  await pagina.setContent(`
    <base href="${base}/">
    <style>${fuentes}</style>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box }
      body {
        width: 1200px; height: 630px; display: flex; align-items: center; gap: 60px;
        padding: 0 72px; overflow: hidden;
        background: #FAF7F2; color: #252525;
        font-family: ${familia};
      }
      .marca { display: flex; align-items: center; gap: 14px; margin-bottom: 32px }
      .marca img { width: 52px; height: 52px; border-radius: 15px }
      .marca span { font-size: 30px; font-weight: 900; letter-spacing: -0.02em }
      h1 { font-size: 60px; font-weight: 900; line-height: 1.05; letter-spacing: -0.03em }
      p { margin-top: 22px; font-size: 25px; line-height: 1.45; color: #77716A }
      .pie { margin-top: 32px; font-size: 21px; font-weight: 700; color: #5C7A59 }
      /* El móvil asoma por abajo y se sale del alto a propósito: enseñar la
         pantalla entera a esta escala la dejaría ilegible, y lo que tiene que
         reconocerse de un vistazo es que esto es una app de móvil. */
      .movil {
        flex-shrink: 0; width: 330px; margin-top: 170px;
        border-radius: 40px; border: 1px solid #EDE9E3; background: #F0EDE8;
        overflow: hidden; box-shadow: 0 30px 70px rgba(37,37,37,0.16);
      }
      .movil img { width: 100%; display: block }
    </style>
    <div>
      <div class="marca">
        <img src="data:image/png;base64,${icono.toString('base64')}" alt="">
        <span>Farpi</span>
      </div>
      <h1>Qué tenemos que saber hoy en casa</h1>
      <p>El espacio privado de tu familia: agenda,<br>tareas, comidas y papeles importantes.</p>
      <div class="pie">www.farpi.app</div>
    </div>
    <div class="movil"><img src="data:image/png;base64,${captura.toString('base64')}" alt=""></div>
  `)

  // A que la Nunito esté cargada de verdad: sin esperarla, una de cada tres
  // veces la imagen sale con la tipografía de reserva.
  await pagina.evaluate(() => document.fonts.ready)
  await pagina.evaluate(() => Promise.all(Array.from(document.images, imagen => imagen.decode())))
  await pagina.screenshot({ path: path.join(RAIZ, 'public', 'og.png') })
  await contexto.close()
  process.stdout.write('  compartir → public/og.png\n')
}

await conDemo(3102, async (navegador, base) => {
  const formato = { nombre: 'web', ancho: 390, alto: 844, escala: 3 }
  const pantallas = [...PANTALLAS, { ruta: '/calendar', nombre: 'semana' }]
  const fotos = await fotografiar(navegador, base, formato, pantallas)
  await mkdir(SALIDA, { recursive: true })
  for (const { nombre, imagen } of fotos) {
    await writeFile(path.join(SALIDA, `${nombre}.png`), imagen)
  }
  await componerOg(navegador, base)
})
