import { test, expect } from '@playwright/test'
import { destinoDeLista, entenderEvento, productosEnTodasLasListas, productosParaDictado, separarItems } from '@/lib/dictado'
import { listItem } from './fixtures'

// Lo dictado llega como una frase y la lista necesita ítems. Estas reglas son las
// que se equivocan, así que se prueban sin micrófono.

test.describe('separarItems', () => {
  test('parte por comas y por «y»', () => {
    expect(separarItems('leche, pan y huevos')).toEqual(['Leche', 'Pan', 'Huevos'])
  })

  test('reconoce productos habituales y del catálogo sin puntuación', () => {
    expect(separarItems('compra leche pan huevos')).toEqual(['Leche', 'Pan', 'Huevos'])
    expect(separarItems('pan de molde gasas estériles arroz', ['Pan de molde', 'Gasas estériles']))
      .toEqual(['Pan de molde', 'Gasas estériles', 'Arroz'])
    expect(separarItems('pan integral de masa madre')).toEqual(['Pan integral de masa madre'])
  })

  test('un apellido de producto no se convierte en otro ítem', () => {
    expect(separarItems('jamón serrano, queso rallado y atún')).toEqual(['Jamón serrano', 'Queso rallado', 'Atún'])
    expect(separarItems('yogures naturales y yogures de fresa')).toEqual(['Yogures naturales', 'Yogures de fresa'])
    expect(separarItems('jamón york queso curado')).toEqual(['Jamón york', 'Queso curado'])
  })

  test('las pausas y los puntos separan nombres nuevos sin romper los decimales', () => {
    expect(separarItems('Añade cinta americana.\nTornillos de 2.5 mm\ny brocas a la lista.'))
      .toEqual(['Cinta americana', 'Tornillos de 2.5 mm', 'Brocas'])
  })

  test('un producto nuevo no impide separar los demás en una transcripción larga', () => {
    expect(separarItems('leche entera kombucha huevos papel de cocina pan de molde mandarinas queso'))
      .toEqual(['Leche entera', 'Kombucha', 'Huevos', 'Papel de cocina', 'Pan de molde', 'Mandarinas', 'Queso'])
    expect(separarItems('arroz cereales con miel pan café y leche huevos', ['Café y leche']))
      .toEqual(['Arroz', 'Cereales con miel', 'Pan', 'Café y leche', 'Huevos'])
  })

  test('entiende «también» y «y también» incluso con productos nuevos y sin comas', () => {
    expect(separarItems('necesito sirope de arce y tambien tahini también apunta miso por favor'))
      .toEqual(['Sirope de arce', 'Tahini', 'Miso'])
    expect(separarItems('tahini también y también')).toEqual(['Tahini'])
    expect(separarItems('add tahini and also miso')).toEqual(['Tahini', 'Miso'])
  })

  test('conserva un nombre compuesto conocido y reúne su complemento tras una pausa', () => {
    expect(separarItems('café y leche y también pan\nintegral. Ah, y también leche\nsin lactosa', ['Café y leche']))
      .toEqual(['Café y leche', 'Pan integral', 'Leche sin lactosa'])
    expect(separarItems('pan\nintegral y huevos. Por favor, añade queso\ny también arroz.'))
      .toEqual(['Pan integral', 'Huevos', 'Queso', 'Arroz'])
  })

  test('quita la fórmula de pedir y el destino', () => {
    expect(separarItems('Añade leche, pan y huevos a la compra')).toEqual(['Leche', 'Pan', 'Huevos'])
    expect(separarItems('apunta papel de cocina en la lista de la compra')).toEqual(['Papel de cocina'])
    expect(separarItems('hay que comprar detergente')).toEqual(['Detergente'])
  })

  test('un solo ítem se queda como está, con mayúscula', () => {
    expect(separarItems('leche entera')).toEqual(['Leche entera'])
  })

  test('«compra» sola es un ítem, no una petición', () => {
    expect(separarItems('compra')).toEqual(['Compra'])
  })

  test('no parte una palabra que lleva «y» dentro', () => {
    expect(separarItems('yogur y mayonesa')).toEqual(['Yogur', 'Mayonesa'])
  })

  test('conserva un nombre compuesto de la lista y respeta las comas', () => {
    expect(separarItems('pan y café y leche y huevos', ['Café y leche'])).toEqual(['Pan', 'Café y leche', 'Huevos'])
    expect(separarItems('café, leche', ['Café y leche'])).toEqual(['Café', 'Leche'])
  })

  test('sin repetidos ni vacíos, y sin puntuación del dictado', () => {
    expect(separarItems('pan, Pan,  , leche, café y cafe.')).toEqual(['Pan', 'Leche', 'Café'])
    expect(separarItems('   ')).toEqual([])
  })

  test('también en inglés', () => {
    expect(separarItems('add milk, bread and eggs to the shopping list')).toEqual(['Milk', 'Bread', 'Eggs'])
  })
})

test.describe('productosParaDictado', () => {
  test('ignora tildes, espacios y mayúsculas y prioriza un producto que ya está pendiente', () => {
    const habitual = listItem({ text: 'Café molido', completed: true })
    const pendiente = listItem({ text: 'café molido', quantity: 3 })
    expect(productosParaDictado('  CAFE   MOLIDO ', [habitual, pendiente])).toEqual({
      exacto: pendiente, parecidos: [],
    })
  })

  test('una coincidencia parcial ofrece las variantes sin elegir por la familia', () => {
    const entera = listItem({ text: 'Leche entera' })
    const sinLactosa = listItem({ text: 'Leche sin lactosa' })
    const pan = listItem({ text: 'Pan de molde' })
    expect(productosParaDictado('leche', [entera, sinLactosa, pan])).toEqual({ parecidos: [entera, sinLactosa] })
    expect(productosParaDictado('huevos', [pan])).toEqual({ parecidos: [] })
  })
})

test('el catálogo general prioriza el exacto único y conserva la elección entre listas', () => {
  const normal = listItem({ id: 'a', list_id: 'compra', text: 'Gasas', completed: true })
  const pendiente = listItem({ id: 'b', list_id: 'compra', text: 'Gasas' })
  const otraLista = listItem({ id: 'c', list_id: 'farmacia', text: 'Gasas' })
  const variante = listItem({ id: 'd', list_id: 'farmacia', text: 'Gasas estériles' })

  expect(productosEnTodasLasListas('gasas', [normal, pendiente, variante]))
    .toEqual({ automatico: pendiente, opciones: [pendiente] })
  expect(productosEnTodasLasListas('gasas', [normal, pendiente, otraLista, variante]))
    .toEqual({ automatico: undefined, opciones: [pendiente, otraLista] })
  expect(productosEnTodasLasListas('estériles', [normal, variante]))
    .toEqual({ automatico: undefined, opciones: [variante] })
})

test.describe('destinoDeLista', () => {
  const listas = [
    { id: 'compra', name: 'Compra' },
    { id: 'grande', name: 'Compra grande' },
    { id: 'ferre', name: 'Ferretería' },
  ]

  test('lee la lista del final de la frase', () => {
    expect(destinoDeLista('tornillos y cinta a la ferretería', listas))
      .toEqual({ frase: 'tornillos y cinta', listaId: 'ferre' })
    expect(destinoDeLista('añade leche en la lista de la compra', listas))
      .toEqual({ frase: 'añade leche', listaId: 'compra' })
  })

  test('la de nombre más largo gana a la que es parte de él', () => {
    expect(destinoDeLista('detergente a la compra grande', listas).listaId).toBe('grande')
  })

  test('sin lista dicha, no elige ninguna', () => {
    expect(destinoDeLista('leche, pan y huevos', listas)).toEqual({ frase: 'leche, pan y huevos', listaId: null })
  })

  test('un ítem que se llama como una lista no la elige sin preposición', () => {
    expect(destinoDeLista('tarta ferretería', listas).listaId).toBeNull()
  })
})

test.describe('entenderEvento', () => {
  // Miércoles 7 de octubre de 2026.
  const hoy = new Date(2026, 9, 7)
  const gente = [
    { nombre: 'Leo', child_id: 'leo', member_id: null },
    { nombre: 'Marta', child_id: null, member_id: 'marta' },
  ]

  test('día de mañana y hora de la tarde', () => {
    expect(entenderEvento('Dentista mañana a las 5 de la tarde', hoy)).toEqual({
      titulo: 'Dentista', fecha: '2026-10-08', hora: '17:00', persona: null,
    })
  })

  test('día de la semana, hora y media, y a quién le toca', () => {
    expect(entenderEvento('revisión de Leo el viernes a las 10 y media', hoy, gente)).toEqual({
      titulo: 'Revisión de Leo', fecha: '2026-10-09', hora: '10:30', persona: { child_id: 'leo', member_id: null },
    })
  })

  test('«de la mañana» es la franja, no el día de mañana', () => {
    const e = entenderEvento('reunión a las 9 de la mañana', hoy)
    expect(e.hora).toBe('09:00')
    expect(e.fecha).toBeNull()
  })

  test('hora en 24 horas y en palabras', () => {
    expect(entenderEvento('cena hoy a las 21:00', hoy).hora).toBe('21:00')
    expect(entenderEvento('yoga a las ocho menos cuarto', hoy).hora).toBe('07:45')
    expect(entenderEvento('yoga a las cinco y cuarto', hoy).hora).toBe('17:15')
  })

  test('las doce de la noche son las 00:00, no el mediodía', () => {
    expect(entenderEvento('cena a las 12 de la noche', hoy).hora).toBe('00:00')
    expect(entenderEvento('vuelo a las doce y media de la noche', hoy).hora).toBe('00:30')
    expect(entenderEvento('fiesta a las doce menos cuarto de la noche', hoy).hora).toBe('23:45')
    expect(entenderEvento('comida a las 12 de la mañana', hoy).hora).toBe('12:00')
    expect(entenderEvento('comida a las 12 y media', hoy).hora).toBe('12:30')
  })

  test('«a las 17 horas» no deja «horas» en el título', () => {
    expect(entenderEvento('Dentista mañana a las 17 horas', hoy)).toEqual({
      titulo: 'Dentista', fecha: '2026-10-08', hora: '17:00', persona: null,
    })
    expect(entenderEvento('reunión a las 9 horas', hoy).hora).toBe('09:00')
  })

  test('el día de la semana es el próximo, nunca hoy', () => {
    expect(entenderEvento('piscina el miércoles', hoy).fecha).toBe('2026-10-14')
  })

  test('un día del mes, este mes o el siguiente, y con mes dicho', () => {
    expect(entenderEvento('reunión el 20', hoy).fecha).toBe('2026-10-20')
    expect(entenderEvento('reunión el 5', hoy).fecha).toBe('2026-11-05')
    expect(entenderEvento('cumple el 15 de octubre', hoy).fecha).toBe('2026-10-15')
    expect(entenderEvento('cumple el 3 de octubre', hoy).fecha).toBe('2027-10-03')
  })

  test('lo que no entiende se queda en null y el resto es el título', () => {
    expect(entenderEvento('Dentista', hoy)).toEqual({ titulo: 'Dentista', fecha: null, hora: null, persona: null })
    expect(entenderEvento('apunta comprar regalo el sábado en el calendario', hoy))
      .toEqual({ titulo: 'Comprar regalo', fecha: '2026-10-10', hora: null, persona: null })
  })

  test('pasado mañana', () => {
    expect(entenderEvento('pediatra pasado mañana', hoy).fecha).toBe('2026-10-09')
  })
})
