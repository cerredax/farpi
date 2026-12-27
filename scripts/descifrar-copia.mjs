// Abre una copia cifrada de Farpi sin la app.
//
//   node scripts/descifrar-copia.mjs farpi-casa-2026-12-27.cifrada.json > copia.json
//
// Pide la clave por la terminal (no se escribe en el historial del shell) y saca
// el JSON de la copia por la salida estándar. Todo pasa en esta máquina: no hay
// red de por medio. Necesita Node 22.18 o posterior, que carga TypeScript tal
// cual: el descifrado es el mismo archivo que usa la app (`src/lib/copia-cifrada.ts`),
// no una copia suya que pueda dejar de coincidir.
//
// Si no hay Node a mano, el formato está escrito en `docs/project-status.md`
// («Copia de seguridad») y se abre con cualquier herramienta que haga PBKDF2 y
// AES-GCM.

import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { descifrarCopia, ErrorDeCopia } from '../src/lib/copia-cifrada.ts'

const ruta = process.argv[2]
if (!ruta) {
  console.error('Uso: node scripts/descifrar-copia.mjs <archivo.cifrada.json> > copia.json')
  process.exit(2)
}

function pedirClave() {
  return new Promise(resolve => {
    const rl = createInterface({ input: process.stdin, output: process.stderr, terminal: true })
    // Sin eco: lo que se teclea no aparece en pantalla.
    rl._writeToOutput = () => {}
    process.stderr.write('Clave de la copia: ')
    rl.question('', respuesta => {
      rl.close()
      process.stderr.write('\n')
      resolve(respuesta)
    })
  })
}

const archivo = readFileSync(ruta, 'utf8')
const clave = process.env.FARPI_CLAVE_COPIA ?? await pedirClave()

try {
  process.stdout.write(await descifrarCopia(archivo, clave))
} catch (error) {
  if (error instanceof ErrorDeCopia) {
    console.error(error.motivo === 'formato'
      ? 'Esto no es una copia cifrada de Farpi, o está incompleta.'
      : 'La clave no es correcta o el archivo se ha modificado.')
    process.exit(1)
  }
  throw error
}
