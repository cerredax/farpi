/**
 * Lo que se dicta para apuntar algo: de una frase a lo que Farpi sabe guardar.
 *
 * Pura y aquí —y no dentro de un sheet— porque es la parte que se equivoca, y las
 * reglas de «qué es un ítem» o «qué día es mañana» hay que poder probarlas sin
 * navegador ni micrófono. El reconocimiento de voz lo hace el navegador
 * (`useDictado`); esto solo interpreta lo que ya viene escrito.
 *
 * Es deliberadamente simple: lo que no entiende lo deja como está, y quien llama
 * enseña el resultado **antes** de guardar.
 */

import { normalizaParaBuscar } from './text'
import type { ListItem } from '@/types'

/** Minúsculas y sin acentos, para comparar lo que dice la voz con lo que está escrito. */
function sinAcentos(texto: string): string {
  return texto.normalize('NFC').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

function escaparParaRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Un texto con la primera en mayúscula, como los apuntados a mano. */
function conMayuscula(texto: string): string {
  return texto.charAt(0).toLocaleUpperCase() + texto.slice(1)
}

// ─── Ítems de una lista ──────────────────────────────────────────────────────

/** «Añade», «apunta», «hay que comprar»… al principio de la frase. */
const PETICION_AL_PRINCIPIO =
  /^(?:por favor,?\s+)?(?:a[ñn][aá]de(?:me)?|a[ñn]adir|apunta(?:me|r)?|pon(?:me|er)?|mete|necesito|necesitamos|hay que comprar|tenemos que comprar|falta|faltan|compra(?:r)?|add|put)\s+/i

/** «…a la compra», «…en la lista de la compra» al final. */
const DESTINO_AL_FINAL =
  /\s+(?:a|en|to|on)\s+(?:la|el|the|my|our)?\s*(?:lista|compra|cesta|list|shopping(?:\s+list)?|basket)(?:\s+de\s+la\s+compra)?\s*[.!?]*$/i

const SEPARADOR_ORAL = /^(?:y|e|tambien|and|also)$/
const ENLACE_DE_NOMBRE = /^(?:de|del|con|sin|en|para|al|of|with|without|in|for)$/
const ARTICULO = /^(?:el|la|los|las|un|una|unos|unas|the|a|an)$/
const VARIANTE = /^(?:entera|entero|semidesnatada|desnatada|integral|molido|molida|rallado|rallada|fresco|fresca|camperos|camperas|congelado|congelada|cocido|cocida|seco|seca|natural|naturales|organico|organica|serrano|serrana|iberico|iberica|york|curado|curada|whole|fresh|frozen|ground|skimmed)$/
const PRODUCTOS_HABITUALES = [
  'aceite', 'agua', 'arroz', 'azúcar', 'café', 'cereales', 'detergente', 'galletas',
  'harina', 'huevos', 'leche', 'manzanas', 'naranjas', 'pan', 'pasta', 'patatas',
  'plátanos', 'pollo', 'queso', 'sal', 'tomates', 'yogur', 'yogures', 'zanahorias',
  'aguacates', 'atún', 'avena', 'cebollas', 'chocolate', 'fresas', 'garbanzos', 'jamón',
  'lechuga', 'lentejas', 'limones', 'mandarinas', 'mantequilla', 'miel', 'nueces',
  'pepinos', 'peras', 'pimientos', 'salmón', 'uvas', 'vinagre', 'zumo',
  'aceite de oliva', 'pan de molde', 'papel de cocina', 'papel higiénico',
  'apples', 'bread', 'cheese', 'eggs', 'flour', 'milk', 'potatoes', 'rice', 'water', 'yogurt',
]

function claveDeProducto(texto: string): string {
  return normalizaParaBuscar(texto.trim().replace(/\s+/g, ' '))
}

function indexarNombres(productosConocidos: string[]): Map<string, string[][]> {
  const nombres = new Set([...productosConocidos, ...PRODUCTOS_HABITUALES].map(claveDeProducto))
  const porInicio = new Map<string, string[][]>()
  for (const nombre of nombres) {
    if (!nombre) continue
    const palabras = nombre.split(' ')
    const inicio = palabras[0]
    const candidatos = porInicio.get(inicio) ?? []
    candidatos.push(palabras)
    porInicio.set(inicio, candidatos)
  }
  for (const candidatos of porInicio.values()) candidatos.sort((a, b) => b.length - a.length)
  return porInicio
}

/** Localiza productos completos y aprovecha las expresiones que separan una enumeración. */
function reconocerProductos(trozo: string, conocidos: Map<string, string[][]>): string[] {
  const palabras = trozo.split(' ')
  const normalizadas = palabras.map(claveDeProducto)
  const items: string[] = []
  let pendiente = 0
  let puedeCompletar = false

  function recogerHasta(fin: number) {
    if (pendiente >= fin) return
    let inicioNuevo = pendiente
    if (puedeCompletar) {
      while (inicioNuevo < fin && VARIANTE.test(normalizadas[inicioNuevo])) inicioNuevo++
      if (inicioNuevo < fin && ENLACE_DE_NOMBRE.test(normalizadas[inicioNuevo])) inicioNuevo = fin
      if (inicioNuevo > pendiente) items[items.length - 1] += ` ${palabras.slice(pendiente, inicioNuevo).join(' ')}`
    }
    if (inicioNuevo < fin) items.push(palabras.slice(inicioNuevo, fin).join(' '))
  }

  for (let inicio = 0; inicio < palabras.length;) {
    const anterior = normalizadas[inicio - 1] ?? ''
    const complemento = ENLACE_DE_NOMBRE.test(anterior) ||
      (ARTICULO.test(anterior) && ENLACE_DE_NOMBRE.test(normalizadas[inicio - 2] ?? ''))
    const palabra = normalizadas[inicio]
    const producto = !complemento && conocidos.get(palabra)?.find(candidato =>
      candidato.every((parte, desplazamiento) => parte === normalizadas[inicio + desplazamiento]),
    )

    if (producto) {
      const fin = inicio + producto.length
      recogerHasta(inicio)
      items.push(palabras.slice(inicio, fin).join(' '))
      pendiente = inicio = fin
      puedeCompletar = true
    } else if (SEPARADOR_ORAL.test(palabra) || (palabra === 'ah' && SEPARADOR_ORAL.test(normalizadas[inicio + 1] ?? ''))) {
      recogerHasta(inicio)
      inicio++
      while (inicio < palabras.length && SEPARADOR_ORAL.test(normalizadas[inicio])) inicio++
      const peticion = PETICION_AL_PRINCIPIO.exec(palabras.slice(inicio).join(' '))
      if (peticion) inicio += peticion[0].trim().split(' ').length
      pendiente = inicio
      puedeCompletar = false
    } else {
      inicio++
    }
  }
  recogerHasta(palabras.length)
  return items
}

/** Una pausa antes de «sin lactosa» o «integral» puede venir del transcriptor. */
function tramosDictados(frase: string): string[] {
  return frase.split(/[;!?]+|(?<!\d)[.,]|[.,](?!\d)/).flatMap(tramo => {
    const grupos: string[] = []
    for (const fragmento of tramo.split(/[\r\n]+/)) {
      const limpio = fragmento.trim().replace(/\s+/g, ' ')
      if (!limpio || /^(?:ah|por favor)$/i.test(limpio)) continue
      const primera = claveDeProducto(limpio.split(' ')[0])
      if (grupos.length > 0 && (ENLACE_DE_NOMBRE.test(primera) || VARIANTE.test(primera))) {
        grupos[grupos.length - 1] += ` ${limpio}`
      } else {
        grupos.push(limpio)
      }
    }
    return grupos
  })
}

/** Una edición manual define los límites de los nombres, uno por línea. */
export function nombresDictados(lineas: string[]): string[] {
  const vistos = new Set<string>()
  const nombres: string[] = []
  for (const linea of lineas) {
    const nombre = linea.trim().replace(/\s+/g, ' ')
    const clave = claveDeProducto(nombre)
    if (!clave || vistos.has(clave)) continue
    vistos.add(clave)
    nombres.push(conMayuscula(nombre))
  }
  return nombres
}

/**
 * Parte lo dictado en ítems, sin repetidos y sin vacíos.
 *
 * «Añade leche, pan y huevos a la compra» → `['Leche', 'Pan', 'Huevos']`.
 * «Sal y pimienta» se conserva entero si ese producto ya está en la lista.
 */
export function separarItems(frase: string, productosConocidos: string[] = []): string[] {
  let resto = frase.trim().replace(/[,\s]+por favor[.!?]*$/i, '')
  resto = resto.replace(DESTINO_AL_FINAL, '')
  // Solo se quita la petición si queda algo detrás: «compra» a secas es un ítem.
  resto = resto.replace(PETICION_AL_PRINCIPIO, '')
  resto = resto.replace(/[¡¿]/g, '')

  const reconocibles = indexarNombres(productosConocidos)
  return nombresDictados(tramosDictados(resto)
    .flatMap(grupo => reconocerProductos(grupo.replace(PETICION_AL_PRINCIPIO, ''), reconocibles)))
}

function coincidenciasDeProducto(texto: string, items: ListItem[]) {
  const clave = claveDeProducto(texto)
  const coincidencias = items.map(item => ({
    item,
    nombre: claveDeProducto(item.text),
  }))
  const exactos = coincidencias.filter(({ nombre }) => nombre === clave).map(({ item }) => item)
  if (exactos.length || !clave) return { exactos, parecidos: [] }

  const palabras = clave.split(' ')
  const parecidos = coincidencias.filter(({ nombre }) => {
    const palabrasDelProducto = nombre.split(' ')
    return palabras.every(palabra => palabrasDelProducto.includes(palabra))
  }).map(({ item }) => item)

  return { exactos, parecidos }
}

/** Dentro de una lista se reutiliza el pendiente si el producto está repetido. */
export function productosParaDictado(texto: string, items: ListItem[]): { exacto?: ListItem; parecidos: ListItem[] } {
  const { exactos, parecidos } = coincidenciasDeProducto(texto, items)
  return { exacto: exactos.find(item => !item.completed) ?? exactos[0], parecidos }
}

/** En el dictado general, un nombre exacto solo decide el destino si está en una única lista. */
export function productosEnTodasLasListas(texto: string, items: ListItem[]) {
  const { exactos, parecidos } = coincidenciasDeProducto(texto, items)
  const porLista = new Map<string, ListItem>()
  for (const item of exactos) {
    const anterior = porLista.get(item.list_id)
    if (!anterior || (anterior.completed && !item.completed)) porLista.set(item.list_id, item)
  }
  const opcionesExactas = [...porLista.values()]
  return {
    automatico: opcionesExactas.length === 1 ? opcionesExactas[0] : undefined,
    opciones: opcionesExactas.length ? opcionesExactas : parecidos,
  }
}

/**
 * Si la frase termina diciendo **a qué lista** va («…a la ferretería»), la lista y
 * lo que queda de la frase sin ese final.
 *
 * Se mira solo el final y con una preposición delante, para que un ítem que se
 * llame como una lista («tarta de compra») no la elija por accidente. Las listas
 * de nombre más largo van primero: «Compra grande» gana a «Compra».
 */
export function destinoDeLista(
  frase: string,
  listas: { id: string; name: string }[],
): { frase: string; listaId: string | null } {
  const normal = sinAcentos(frase)
  const porLargo = [...listas].sort((a, b) => b.name.length - a.name.length)
  for (const lista of porLargo) {
    const nombre = sinAcentos(lista.name).trim()
    if (!nombre) continue
    const final = new RegExp(
      '\\s+(?:a|en|para|de)\\s+(?:la|el|las|los|mi|nuestra)?\\s*(?:lista\\s+(?:de\\s+(?:la\\s+)?)?)?' +
        escaparParaRegex(nombre) + '\\s*[.!]?$',
    )
    const encaje = final.exec(normal)
    if (encaje) return { frase: frase.slice(0, encaje.index), listaId: lista.id }
  }
  return { frase, listaId: null }
}

// ─── Un plan del calendario ──────────────────────────────────────────────────

/** Lo que se ha entendido de un plan dictado. Lo que no se entendió es `null`. */
export interface EventoDictado {
  titulo: string
  /** `YYYY-MM-DD`, en el calendario de quien mira. */
  fecha: string | null
  /** `HH:mm`. */
  hora: string | null
  persona: { child_id: string | null; member_id: string | null } | null
}

const DIAS_DE_LA_SEMANA = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]
const NUMEROS_EN_PALABRAS: Record<string, number> = {
  una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7,
  ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
}

function aFecha(fecha: Date): string {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0')
  const dia = String(fecha.getDate()).padStart(2, '0')
  return `${fecha.getFullYear()}-${mes}-${dia}`
}

function sumarDias(base: Date, dias: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + dias)
}

/** Quita de la frase (y de su copia sin acentos) el trozo que casó, para que no quede en el título. */
function recortar(original: string, normal: string, encaje: RegExpExecArray): [string, string] {
  const desde = encaje.index
  const hasta = desde + encaje[0].length
  return [
    original.slice(0, desde) + ' ' + original.slice(hasta),
    normal.slice(0, desde) + ' ' + normal.slice(hasta),
  ]
}

/**
 * Entiende «dentista mañana a las cinco de la tarde» como un plan.
 *
 * Saca el día, la hora y a quién le toca, y deja el resto como título. **Lo que no
 * entiende se queda `null`**, y quien llama no lo toca: es un formulario que se
 * revisa antes de guardar, y una fecha mal adivinada es peor que ninguna.
 *
 * Dos suposiciones que conviene saber: sin decir mañana, tarde o noche, una hora
 * de la 1 a las 7 se toma por la tarde («a las 5» son las 17:00), porque nadie
 * apunta un plan a las cinco de la madrugada; y un día de la semana es **el
 * próximo**, nunca hoy («el viernes», dicho en viernes, es el de dentro de ocho
 * días).
 */
export function entenderEvento(
  frase: string,
  hoy: Date,
  personas: { nombre: string; child_id: string | null; member_id: string | null }[] = [],
): EventoDictado {
  let original = frase.normalize('NFC').trim()
  let normal = sinAcentos(original)

  // La hora, primero: «de la mañana» es una franja y no el día de mañana.
  let hora: string | null = null
  const HORA = new RegExp(
    '\\b(?:a\\s+las?|sobre\\s+las)\\s+(\\d{1,2}|' + Object.keys(NUMEROS_EN_PALABRAS).join('|') + ')' +
      '(?:\\s*[:.h]\\s*(\\d{2}))?' +
      // «a las 17 horas»: la palabra se va con la hora y no se queda en el título.
      '(?:\\s+horas?\\b)?' +
      '(?:\\s+(y\\s+media|y\\s+cuarto|menos\\s+cuarto|en\\s+punto))?' +
      '(?:\\s+(?:de|por)\\s+la\\s+(manana|tarde|noche|madrugada))?',
  )
  const h = HORA.exec(normal)
  if (h) {
    let horas = /^\d+$/.test(h[1]) ? Number(h[1]) : NUMEROS_EN_PALABRAS[h[1]]
    const franja = h[4]
    // La franja manda sobre la hora que se dijo, y «menos cuarto» resta después:
    // «las ocho menos cuarto» son las 7:45 de la mañana, no de la tarde.
    // Las doce de la noche son las 00:00 (o las 24 si luego se resta: «menos cuarto» = 23:45).
    if ((franja === 'noche' || franja === 'madrugada') && horas === 12) horas = h[3]?.startsWith('menos') ? 24 : 0
    else if ((franja === 'tarde' || franja === 'noche') && horas < 12) horas += 12
    else if (!franja && horas >= 1 && horas <= 7) horas += 12
    let minutos = h[2] ? Number(h[2]) : 0
    if (h[3]?.startsWith('y media')) minutos = 30
    else if (h[3]?.startsWith('y cuarto')) minutos = 15
    else if (h[3]?.startsWith('menos')) { minutos = 45; horas -= 1 }
    if (horas >= 0 && horas < 24 && minutos < 60) {
      hora = `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`
      ;[original, normal] = recortar(original, normal, h)
    }
  }

  // El día. El primero de estos que case manda.
  let fecha: string | null = null
  const dia = (re: RegExp, calcula: (m: RegExpExecArray) => Date | null) => {
    if (fecha) return
    const m = re.exec(normal)
    if (!m) return
    const resultado = calcula(m)
    if (!resultado) return
    fecha = aFecha(resultado)
    ;[original, normal] = recortar(original, normal, m)
  }
  dia(/\bpasado\s+manana\b/, () => sumarDias(hoy, 2))
  dia(/\bmanana\b/, () => sumarDias(hoy, 1))
  dia(/\bhoy\b/, () => hoy)
  dia(/\b(?:el\s+)?(?:proximo\s+)?(domingo|lunes|martes|miercoles|jueves|viernes|sabado)\b/, m => {
    const objetivo = DIAS_DE_LA_SEMANA.indexOf(m[1])
    const falta = (objetivo - hoy.getDay() + 7) % 7 || 7
    return sumarDias(hoy, falta)
  })
  dia(new RegExp('\\bel\\s+(\\d{1,2})\\s+de\\s+(' + MESES.join('|') + ')\\b'), m => {
    const mes = MESES.indexOf(m[2])
    let candidata = new Date(hoy.getFullYear(), mes, Number(m[1]))
    if (candidata.getMonth() !== mes) return null
    if (aFecha(candidata) < aFecha(hoy)) candidata = new Date(hoy.getFullYear() + 1, mes, Number(m[1]))
    return candidata
  })
  dia(/\bel\s+(\d{1,2})\b/, m => {
    const numero = Number(m[1])
    if (numero < 1 || numero > 31) return null
    let candidata = new Date(hoy.getFullYear(), hoy.getMonth(), numero)
    if (aFecha(candidata) < aFecha(hoy)) candidata = new Date(hoy.getFullYear(), hoy.getMonth() + 1, numero)
    return candidata.getDate() === numero ? candidata : null
  })

  // A quién le toca: el primer nombre de la casa que aparezca como palabra entera.
  let persona: EventoDictado['persona'] = null
  for (const p of personas) {
    const nombre = sinAcentos(p.nombre).trim()
    if (nombre && new RegExp('\\b' + escaparParaRegex(nombre) + '\\b').test(normal)) {
      persona = { child_id: p.child_id, member_id: p.member_id }
      break
    }
  }

  const titulo = original
    .replace(/^(?:por favor,?\s+)?(?:a[ñn][aá]de(?:me)?|a[ñn]adir|apunta(?:me|r)?|pon(?:me|er)?|recu[eé]rdame|tengo|tenemos|hay)\s+/i, '')
    .replace(/\s+(?:en|al)\s+(?:el\s+)?calendario\s*$/i, '')
    .replace(/[.!?¡¿]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // Lo que quedó colgando al quitar el día o la hora: «Dentista el», «Cena para».
    .replace(/(?:\s+(?:el|la|los|las|a|de|del|para|por|en|con|y))+$/i, '')
    .replace(/^(?:el|la|los|las|a|de|para|y)\s+/i, '')
    .trim()

  return { titulo: titulo ? conMayuscula(titulo) : '', fecha, hora, persona }
}
