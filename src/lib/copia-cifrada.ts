/**
 * La copia de seguridad, cifrada con una clave que solo sabe quien la descarga.
 *
 * **Todo pasa en el navegador** con WebCrypto, la API estándar: la clave no se
 * guarda en Farpi, no viaja a ningún servidor y no tiene nada que ver con la
 * contraseña de entrar. Si se olvida, la copia no se abre, y no hay nadie que
 * pueda abrirla: es el precio de que tampoco pueda abrirla quien se encuentre el
 * archivo en una carpeta de Descargas, un pendrive o una nube sincronizada.
 *
 * - Clave: PBKDF2 con SHA-256, 600.000 vueltas (lo que recomienda OWASP para
 *   PBKDF2-SHA256) y una sal aleatoria de 16 bytes por copia.
 * - Cifrado: AES-256-GCM con un IV aleatorio de 12 bytes. GCM autentica: un solo
 *   bit cambiado en el archivo y el descifrado falla, no devuelve basura.
 * - La cabecera (formato, versión, parámetros) va como *datos adicionales*
 *   autenticados: tampoco se puede tocar sin que se note, ni para bajar las
 *   vueltas y hacer más barato adivinar la clave.
 *
 * **Este archivo no importa nada**, a propósito: así lo puede cargar tal cual
 * `scripts/descifrar-copia.mjs`, que es el camino de vuelta el día que no haya
 * app. Lo que cambie aquí, cambia allí sin copiarlo.
 */

export const FORMATO_COPIA_CIFRADA = 'farpi-copia-cifrada'
export const VERSION_COPIA_CIFRADA = 1
export const ITERACIONES_POR_DEFECTO = 600_000
/** Por debajo, un archivo no se acepta: alguien ha tocado los parámetros o no es nuestro. */
const ITERACIONES_MINIMAS = 100_000
/** Por encima, tampoco: un archivo hecho a mano no puede dejar el navegador colgado. */
const ITERACIONES_MAXIMAS = 10_000_000
export const LONGITUD_MINIMA_DE_CLAVE = 10

export interface CopiaCifrada {
  formato: typeof FORMATO_COPIA_CIFRADA
  version: typeof VERSION_COPIA_CIFRADA
  kdf: { nombre: 'PBKDF2'; hash: 'SHA-256'; iteraciones: number; sal: string }
  cifrado: { nombre: 'AES-GCM'; iv: string }
  /** El JSON de la copia, cifrado, en base64. */
  datos: string
}

/**
 * Por qué no se pudo abrir. Una clave equivocada y un archivo manipulado son **el
 * mismo error** a propósito: GCM no sabe distinguirlos, y decir cuál de los dos es
 * le daría pistas a quien prueba claves.
 */
export type MotivoDeCopia = 'formato' | 'clave-o-manipulado'

export class ErrorDeCopia extends Error {
  readonly motivo: MotivoDeCopia
  constructor(motivo: MotivoDeCopia) {
    super(motivo)
    this.name = 'ErrorDeCopia'
    this.motivo = motivo
  }
}

/** `null` si vale; si no, qué le pasa. Se comprueba antes de cifrar, no al abrir. */
export function problemaDeClave(clave: string, repetida: string): 'corta' | 'no-coincide' | null {
  if (clave.length < LONGITUD_MINIMA_DE_CLAVE) return 'corta'
  if (clave !== repetida) return 'no-coincide'
  return null
}

function aBase64(bytes: Uint8Array): string {
  let binario = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binario)
}

function deBase64(texto: string): Uint8Array<ArrayBuffer> {
  const binario = atob(texto)
  const bytes = new Uint8Array(binario.length)
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i)
  return bytes
}

/** La cabecera, siempre con las claves en el mismo orden: es lo que se autentica. */
function cabeceraAutenticada(c: Omit<CopiaCifrada, 'datos'>): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(JSON.stringify([
    c.formato, c.version, c.kdf.nombre, c.kdf.hash, c.kdf.iteraciones, c.kdf.sal, c.cifrado.nombre, c.cifrado.iv,
  ]))
}

async function derivarClave(clave: string, sal: Uint8Array<ArrayBuffer>, iteraciones: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteraciones },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

/** Cifra el texto de una copia y devuelve el archivo, ya en JSON. */
export async function cifrarCopia(
  texto: string,
  clave: string,
  iteraciones: number = ITERACIONES_POR_DEFECTO,
): Promise<string> {
  const sal = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cabecera: Omit<CopiaCifrada, 'datos'> = {
    formato: FORMATO_COPIA_CIFRADA,
    version: VERSION_COPIA_CIFRADA,
    kdf: { nombre: 'PBKDF2', hash: 'SHA-256', iteraciones, sal: aBase64(sal) },
    cifrado: { nombre: 'AES-GCM', iv: aBase64(iv) },
  }
  const llave = await derivarClave(clave, sal, iteraciones)
  const cifrado = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: cabeceraAutenticada(cabecera) },
    llave,
    new TextEncoder().encode(texto),
  )
  const archivo: CopiaCifrada = { ...cabecera, datos: aBase64(new Uint8Array(cifrado)) }
  return JSON.stringify(archivo, null, 2)
}

/** Lee la cabecera de un archivo sin descifrarlo, o lanza `formato`. */
function leerCopia(archivo: string): CopiaCifrada {
  let c: CopiaCifrada
  try {
    c = JSON.parse(archivo)
  } catch {
    throw new ErrorDeCopia('formato')
  }
  const valida =
    c !== null && typeof c === 'object' &&
    c.formato === FORMATO_COPIA_CIFRADA && c.version === VERSION_COPIA_CIFRADA &&
    c.kdf?.nombre === 'PBKDF2' && c.kdf.hash === 'SHA-256' &&
    Number.isInteger(c.kdf.iteraciones) &&
    c.kdf.iteraciones >= ITERACIONES_MINIMAS && c.kdf.iteraciones <= ITERACIONES_MAXIMAS &&
    typeof c.kdf.sal === 'string' && c.cifrado?.nombre === 'AES-GCM' &&
    typeof c.cifrado.iv === 'string' && typeof c.datos === 'string'
  if (!valida) throw new ErrorDeCopia('formato')
  return c
}

/** Descifra un archivo de copia. Lanza `ErrorDeCopia` si no es una copia, si la clave no es o si alguien lo tocó. */
export async function descifrarCopia(archivo: string, clave: string): Promise<string> {
  const c = leerCopia(archivo)
  let sal: Uint8Array<ArrayBuffer>, iv: Uint8Array<ArrayBuffer>, datos: Uint8Array<ArrayBuffer>
  try {
    sal = deBase64(c.kdf.sal)
    iv = deBase64(c.cifrado.iv)
    datos = deBase64(c.datos)
  } catch {
    throw new ErrorDeCopia('formato')
  }
  if (sal.length !== 16 || iv.length !== 12) throw new ErrorDeCopia('formato')

  const llave = await derivarClave(clave, sal, c.kdf.iteraciones)
  try {
    const claro = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: cabeceraAutenticada(c) },
      llave,
      datos,
    )
    return new TextDecoder().decode(claro)
  } catch {
    throw new ErrorDeCopia('clave-o-manipulado')
  }
}

/** Si un texto parece una copia cifrada de Farpi (para decir «esto va con clave» en vez de «no es JSON»). */
export function esCopiaCifrada(archivo: string): boolean {
  try {
    leerCopia(archivo)
    return true
  } catch {
    return false
  }
}
