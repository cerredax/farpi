/**
 * Capturas reales para la ficha de Google Play, sin datos de producción.
 * Ejecutar: node scripts/gen-capturas-play.mjs
 * La web y sus imágenes de portada no se modifican con este comando.
 */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { conDemo, fotografiar, INSTANTE } from './capturas-demo.mjs'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SALIDA = path.join(RAIZ, 'google-play', 'capturas')
const FORMATOS = [
  { nombre: 'telefono', ancho: 432, alto: 768, escala: 2.5 },
  { nombre: 'tablet-7', ancho: 720, alto: 1280, escala: 1.5 },
  { nombre: 'tablet-10', ancho: 1280, alto: 720, escala: 1.5 },
]

await conDemo(3103, async (navegador, base) => {
  const inventario = []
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
    }
  }
  await writeFile(path.join(SALIDA, 'inventario.json'), JSON.stringify({
    generado: new Date().toISOString(),
    datos: 'Demostración local, sin conexión a Supabase',
    fechaDemo: INSTANTE.toISOString(),
    archivos: inventario,
  }, null, 2) + '\n')
  console.log(`Comprobadas ${inventario.length} capturas en google-play/capturas/.`)
})
