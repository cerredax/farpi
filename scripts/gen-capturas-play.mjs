/**
 * Capturas reales para la ficha de Google Play, sin datos de producción, y el
 * gráfico destacado de 1024×500 compuesto con la de Inicio del teléfono.
 * Ejecutar: node scripts/gen-capturas-play.mjs
 * La web y sus imágenes de portada no se modifican con este comando.
 */
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { conDemo, fotografiar, INSTANTE } from './capturas-demo.mjs'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SALIDA = path.join(RAIZ, 'google-play', 'capturas')
const GRAFICO = path.join(RAIZ, 'google-play', 'grafico-destacado.png')
const FORMATOS = [
  { nombre: 'telefono', ancho: 432, alto: 768, escala: 2.5 },
  { nombre: 'tablet-7', ancho: 720, alto: 1280, escala: 1.5 },
  { nombre: 'tablet-10', ancho: 1280, alto: 720, escala: 1.5 },
]

/**
 * El gráfico destacado de la ficha: la marca y la frase a la izquierda y el
 * teléfono con Inicio a la derecha, cortado por abajo. Hasta el 28-12-2026 era
 * un PNG suelto en el proyecto Android, sin forma de rehacerlo, y se quedó con
 * el Inicio de septiembre. Se compone como `og.png` en `gen-capturas.mjs`: una
 * página suelta con la Nunito que sirve Next y los colores en literal.
 */
async function componerGraficoDestacado(navegador, base, inicio) {
  const icono = await readFile(path.join(RAIZ, 'public', 'icon-192.png'))
  const contexto = await navegador.newContext({
    viewport: { width: 1024, height: 500 },
    deviceScaleFactor: 1,
    locale: 'es-ES',
  })
  try {
    const app = await contexto.newPage()
    await app.goto(`${base}/home`)
    await app.locator('main').waitFor()
    // Next 16 escribe las `url()` de las fuentes relativas a su hoja (`../media/…`):
    // en una página suelta apuntarían a otro sitio y saldría la letra de reserva.
    const fuentes = await app.evaluate(() => Array.from(document.styleSheets)
      .flatMap(hoja => Array.from(hoja.cssRules))
      .filter(regla => regla.type === CSSRule.FONT_FACE_RULE)
      .map(regla => regla.cssText.replace(/url\("([^"]+)"\)/g, (_, ruta) =>
        `url("${new URL(ruta, regla.parentStyleSheet?.href ?? location.href).href}")`))
      .join('\n'))
    const familia = await app.evaluate(() => getComputedStyle(document.body).fontFamily)
    await app.close()
    // Servida desde el mismo origen que la app y no con `setContent`: en `about:blank`
    // el origen es opaco, la petición de la fuente es de otro origen y Next no da CORS.
    const html = `<!doctype html><meta charset="utf-8">
      <style>${fuentes}</style>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box }
        body {
          width: 1024px; height: 500px; position: relative; overflow: hidden;
          background: #FAF7F2; color: #252525; font-family: ${familia};
        }
        .texto { position: absolute; left: 65px; top: 0; bottom: 0; width: 570px;
          display: flex; flex-direction: column; justify-content: center }
        .marca { display: flex; align-items: center; gap: 16px; margin-bottom: 30px }
        .marca img { width: 40px; height: 40px; border-radius: 11px }
        .marca span { font-size: 26px; font-weight: 800; letter-spacing: -0.02em }
        h1 { font-size: 50px; font-weight: 800; line-height: 1.1; letter-spacing: -0.03em }
        p { margin-top: 24px; font-size: 21px; line-height: 1.5; color: #77716A }
        /* El teléfono se sale por abajo a propósito, como en og.png: entero, a
           esta escala, no se leería. Arranca a 46 px para que la barra de
           navegación y el rótulo de «Esta semana» queden fuera y se vea hasta el
           aviso del DNI. */
        .movil { position: absolute; left: 670px; top: 46px; width: 288px;
          border-radius: 36px; border: 1px solid #EDE9E3; background: #F0EDE8;
          overflow: hidden; box-shadow: 0 24px 60px rgba(37,37,37,0.14) }
        .movil img { width: 100%; display: block }
      </style>
      <div class="texto">
        <div class="marca">
          <img src="data:image/png;base64,${icono.toString('base64')}" alt="">
          <span>Farpi</span>
        </div>
        <h1>Qué tenemos que saber<br>hoy en casa</h1>
        <p>El espacio privado de tu familia: agenda, tareas, comidas<br>y papeles importantes.</p>
      </div>
      <div class="movil"><img src="data:image/png;base64,${inicio.toString('base64')}" alt=""></div>`
    await contexto.route(`${base}/grafico-destacado`, ruta => ruta.fulfill({ contentType: 'text/html', body: html }))
    const pagina = await contexto.newPage()
    await pagina.goto(`${base}/grafico-destacado`)
    await pagina.evaluate(() => document.fonts.ready)
    await pagina.evaluate(() => Promise.all(Array.from(document.images, imagen => imagen.decode())))
    const sinNunito = await pagina.evaluate(() => ['400', '800']
      .filter(peso => !Array.from(document.fonts).some(f => f.family === 'Nunito' && f.weight === peso && f.status === 'loaded')))
    assert.equal(sinNunito.length, 0, `La Nunito no cargó en el gráfico destacado (pesos ${sinNunito.join(', ')})`)
    await sharp(await pagina.screenshot()).removeAlpha().png().toFile(GRAFICO)
  } finally {
    await contexto.close()
  }
  const imagen = await sharp(GRAFICO).metadata()
  assert.equal(imagen.width, 1024)
  assert.equal(imagen.height, 500)
  assert.equal(imagen.channels, 3)
  assert.equal(imagen.hasAlpha, false)
  console.log('grafico-destacado.png: 1024×500, RGB')
}

await conDemo(3103, async (navegador, base) => {
  const inventario = []
  let inicioTelefono
  for (const formato of FORMATOS) {
    const carpeta = path.join(SALIDA, formato.nombre)
    const fotos = await fotografiar(navegador, base, formato)
    await mkdir(carpeta, { recursive: true })
    for (const [indice, foto] of fotos.entries()) {
      const nombre = `${String(indice + 1).padStart(2, '0')}-${foto.nombre}.png`
      const destino = path.join(carpeta, nombre)
      await sharp(foto.imagen).removeAlpha().png().toFile(destino)
      const imagen = await sharp(destino).metadata()
      assert.equal(imagen.width, formato.ancho * formato.escala)
      assert.equal(imagen.height, formato.alto * formato.escala)
      assert.equal(imagen.channels, 3)
      assert.equal(imagen.hasAlpha, false)
      assert.equal(Math.max(imagen.width, imagen.height) * 9, Math.min(imagen.width, imagen.height) * 16)
      inventario.push({ archivo: `${formato.nombre}/${nombre}`, ancho: imagen.width, alto: imagen.height })
      console.log(`${formato.nombre}/${nombre}: ${imagen.width}×${imagen.height}, RGB`)
      if (formato.nombre === 'telefono' && foto.nombre === 'inicio') inicioTelefono = await readFile(destino)
    }
  }
  await writeFile(path.join(SALIDA, 'inventario.json'), JSON.stringify({
    generado: new Date().toISOString(),
    datos: 'Demostración local, sin conexión a Supabase',
    fechaDemo: INSTANTE.toISOString(),
    archivos: inventario,
  }, null, 2) + '\n')
  console.log(`Comprobadas ${inventario.length} capturas en google-play/capturas/.`)
  assert(inicioTelefono, 'Falta la captura de Inicio del teléfono para el gráfico destacado')
  await componerGraficoDestacado(navegador, base, inicioTelefono)
})
