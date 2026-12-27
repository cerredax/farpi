import { test, expect } from '@playwright/test'
import {
  cifrarCopia, descifrarCopia, ErrorDeCopia, esCopiaCifrada, ITERACIONES_POR_DEFECTO,
  LONGITUD_MINIMA_DE_CLAVE, problemaDeClave, type CopiaCifrada,
} from '@/lib/copia-cifrada'

// La copia cifrada. Lo que se prueba es lo que no puede fallar el día que hace
// falta: que se abre con su clave, que no se abre con otra y que un archivo tocado
// se rechaza en vez de devolver datos a medias. Todo con datos inventados.

const CLAVE = 'tortuga azul en el tejado'
const COPIA = JSON.stringify({ farpi_export: 2, familia: { id: 'f-prueba', nombre: 'Familia Inventada' }, datos: { notes: [{ title: 'Wifi', body: 'clave-de-mentira-123' }] } })

/** Espera un `ErrorDeCopia` con ese motivo. */
async function fallaCon(promesa: Promise<unknown>, motivo: ErrorDeCopia['motivo']) {
  const error = await promesa.then(() => null, e => e)
  expect(error).toBeInstanceOf(ErrorDeCopia)
  expect((error as ErrorDeCopia).motivo).toBe(motivo)
}

test.describe('copia cifrada', () => {
  // Una sola copia con los parámetros de verdad para casi todo: derivar la clave
  // cuesta lo mismo que en el móvil, y es lo que se quiere probar.
  let archivo: string
  test.beforeAll(async () => {
    archivo = await cifrarCopia(COPIA, CLAVE)
  })

  test('se abre con su clave y devuelve la copia tal cual', async () => {
    expect(await descifrarCopia(archivo, CLAVE)).toBe(COPIA)
  })

  test('el archivo no lleva nada legible de la copia', () => {
    expect(archivo).not.toContain('Familia Inventada')
    expect(archivo).not.toContain('clave-de-mentira-123')
    expect(archivo).not.toContain(CLAVE)
  })

  test('lleva los parámetros para abrirlo y las vueltas de verdad', () => {
    const c = JSON.parse(archivo) as CopiaCifrada
    expect(c.formato).toBe('farpi-copia-cifrada')
    expect(c.kdf).toMatchObject({ nombre: 'PBKDF2', hash: 'SHA-256', iteraciones: ITERACIONES_POR_DEFECTO })
    expect(c.cifrado.nombre).toBe('AES-GCM')
    expect(esCopiaCifrada(archivo)).toBe(true)
    expect(esCopiaCifrada(COPIA)).toBe(false)
  })

  test('una clave equivocada no la abre', async () => {
    await fallaCon(descifrarCopia(archivo, 'tortuga azul en el tejadO'), 'clave-o-manipulado')
    await fallaCon(descifrarCopia(archivo, ''), 'clave-o-manipulado')
  })

  test('un archivo con los datos tocados se rechaza', async () => {
    const c = JSON.parse(archivo) as CopiaCifrada
    const bytes = Buffer.from(c.datos, 'base64')
    bytes[10] ^= 0x01
    await fallaCon(descifrarCopia(JSON.stringify({ ...c, datos: bytes.toString('base64') }), CLAVE), 'clave-o-manipulado')
  })

  test('una cabecera tocada también: la sal o el IV cambiados no pasan', async () => {
    const c = JSON.parse(archivo) as CopiaCifrada
    const otroIv = Buffer.from(c.cifrado.iv, 'base64')
    otroIv[0] ^= 0x01
    await fallaCon(descifrarCopia(JSON.stringify({ ...c, cifrado: { ...c.cifrado, iv: otroIv.toString('base64') } }), CLAVE), 'clave-o-manipulado')
    const otraSal = Buffer.from(c.kdf.sal, 'base64')
    otraSal[0] ^= 0x01
    await fallaCon(descifrarCopia(JSON.stringify({ ...c, kdf: { ...c.kdf, sal: otraSal.toString('base64') } }), CLAVE), 'clave-o-manipulado')
  })

  test('bajar las vueltas para adivinar más deprisa no se acepta', async () => {
    const c = JSON.parse(archivo) as CopiaCifrada
    await fallaCon(descifrarCopia(JSON.stringify({ ...c, kdf: { ...c.kdf, iteraciones: 1000 } }), CLAVE), 'formato')
  })

  test('un archivo cortado o que no es una copia dice que no tiene formato', async () => {
    await fallaCon(descifrarCopia(archivo.slice(0, 50), CLAVE), 'formato')
    await fallaCon(descifrarCopia(COPIA, CLAVE), 'formato')
    await fallaCon(descifrarCopia('no es json', CLAVE), 'formato')
  })

  test('dos copias de lo mismo con la misma clave no se parecen: sal e IV nuevos cada vez', async () => {
    const otra = JSON.parse(await cifrarCopia(COPIA, CLAVE)) as CopiaCifrada
    const una = JSON.parse(archivo) as CopiaCifrada
    expect(otra.kdf.sal).not.toBe(una.kdf.sal)
    expect(otra.cifrado.iv).not.toBe(una.cifrado.iv)
    expect(otra.datos).not.toBe(una.datos)
  })
})

test.describe('problemaDeClave', () => {
  test('pide un mínimo y que las dos coincidan', () => {
    expect(problemaDeClave('corta', 'corta')).toBe('corta')
    expect(problemaDeClave('x'.repeat(LONGITUD_MINIMA_DE_CLAVE), 'otra cosa')).toBe('no-coincide')
    expect(problemaDeClave(CLAVE, CLAVE)).toBeNull()
  })
})
