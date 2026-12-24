import { test, expect, type Page } from '@playwright/test'
import { db } from '@/lib/store/db'
import type { ListItem } from '@/types'

// El micrófono de verdad no se puede probar desde aquí, pero **todo lo que va detrás
// sí**: el navegador de pruebas no trae reconocimiento de voz, así que se le pone uno
// falso que contesta con la frase que diga el test. Lo que se comprueba es el camino
// entero —botón, propuesta, confirmar, guardar— y no que el micrófono entienda.

async function conVoz(page: Page, frase: string | string[]) {
  await page.addInitScript(fragmentos => {
    class ReconocimientoFalso {
      lang = ''
      interimResults = false
      continuous = false
      onresult: ((e: unknown) => void) | null = null
      onerror: ((e: unknown) => void) | null = null
      onend: (() => void) | null = null
      start() {
        setTimeout(() => {
          const resultados = this.continuous ? fragmentos : fragmentos.slice(0, 1)
          for (const [indice] of resultados.entries()) {
            this.onresult?.({ results: resultados.slice(0, indice + 1).map(transcript => [{ transcript }]) })
          }
          this.onend?.()
        }, 30)
      }
      stop() { this.onend?.() }
    }
    const w = window as unknown as Record<string, unknown>
    w.webkitSpeechRecognition = ReconocimientoFalso
    w.SpeechRecognition = ReconocimientoFalso
  }, typeof frase === 'string' ? [frase] : frase)
}

test('Dictar compra reutiliza los productos, permite elegir y conserva las cantidades', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const pan = { ...db.listItems[0], id: 'pan-demo', text: 'Pan de molde', list_id: 'l1', completed: true, quantity: 2 }
  const cafe = { ...pan, id: 'cafe-demo', text: 'Café', completed: false, quantity: 3 }
  const entera = { ...pan, id: 'entera-demo', text: 'Leche entera' }
  const sinLactosa = { ...pan, id: 'sin-lactosa-demo', text: 'Leche sin lactosa' }
  const otraLista = { ...pan, id: 'otra-lista-demo', text: 'Leche', list_id: 'l2' }
  await page.addInitScript(productos => {
    const clave = 'farpi_store_v1'
    if (!localStorage.getItem(clave)) localStorage.setItem(clave, JSON.stringify({ _v: 20, listItems: productos }))
  }, [pan, cafe, entera, sinLactosa, otraLista])
  await conVoz(page, 'pan de molde, cafe, leche y huevos')
  await page.goto('/home')

  const acceso = page.getByRole('button', { name: 'Dictar compra', exact: true })
  await acceso.click()
  const dialogo = page.getByRole('dialog', { name: 'Dictar compra' })
  await expect(dialogo.getByText('Ya estaba pendiente')).toBeVisible()
  const variantes = dialogo.getByRole('combobox', { name: 'Producto para «Leche»' })
  await expect(variantes).toHaveValue('')
  await expect(dialogo.getByRole('button', { name: 'Confirmar', exact: true })).toBeDisabled()
  await variantes.selectOption(entera.id)
  await expect(dialogo.getByText('Se añadirán 3 a «Compra»:')).toBeVisible()
  const guardar = dialogo.getByRole('button', { name: 'Añadir 3', exact: true })
  // La traslación del diálogo al abrirse puede introducir redondeo en boundingBox.
  expect(await guardar.evaluate(boton => Number.parseFloat(getComputedStyle(boton).height))).toBeGreaterThanOrEqual(44)
  const itemsGuardados = () => page.evaluate((): ListItem[] =>
    JSON.parse(localStorage.getItem('farpi_store_v1') ?? '{}').listItems ?? [])

  expect((await itemsGuardados()).find(item => item.id === pan.id)?.completed).toBe(true)
  await guardar.click()
  await expect(dialogo).toHaveAttribute('inert', '')

  const guardados = await itemsGuardados()
  expect(guardados).toHaveLength(6)
  expect(guardados.find(item => item.id === pan.id)).toMatchObject({ completed: false, quantity: 2 })
  expect(guardados.find(item => item.id === cafe.id)).toMatchObject({ completed: false, quantity: 3 })
  expect(guardados.find(item => item.id === entera.id)).toMatchObject({ completed: false })
  expect(guardados.find(item => item.id === sinLactosa.id)).toMatchObject({ completed: true })
  expect(guardados.find(item => item.id === otraLista.id)).toMatchObject({ completed: true })
  expect(guardados.find(item => item.text === 'Huevos')).toMatchObject({ list_id: 'l1', completed: false })

  await page.reload()
  await acceso.click()
  await variantes.selectOption(entera.id)
  await expect(dialogo.getByText('Ya está todo pendiente en «Compra».')).toBeVisible()
  await dialogo.getByRole('button', { name: 'Listo', exact: true }).click()
  await expect(dialogo).toHaveAttribute('inert', '')
  expect(await itemsGuardados()).toHaveLength(6)
})

test('un dictado parcialmente guardado conserva solo los ítems pendientes al reintentar', async ({ page }) => {
  await conVoz(page, 'linterna, termómetro y esparadrapo')
  await page.goto('/lists')
  await page.getByText('Farmacia', { exact: true }).first().click()
  await page.getByRole('button', { name: 'Dictar con la voz' }).click()
  await expect(page.getByText('Se añadirán 3 a «Farmacia»:')).toBeVisible()
  await page.evaluate(() => {
    const original = crypto.randomUUID.bind(crypto)
    let creados = 0
    crypto.randomUUID = (() => {
      if (++creados === 2) throw new Error('sin conexión')
      return original()
    }) as typeof crypto.randomUUID
  })
  await page.getByRole('button', { name: 'Añadir 3', exact: true }).click()
  await expect(page.getByText('Se añadirán 2 a «Farmacia»:')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Linterna', exact: true })).toBeVisible()
  await page.evaluate(() => { delete (crypto as { randomUUID?: unknown }).randomUUID })
  await page.getByRole('button', { name: 'Añadir 2', exact: true }).click()
  for (const texto of ['Linterna', 'Termómetro', 'Esparadrapo']) {
    await expect(page.getByRole('button', { name: texto, exact: true }).first()).toBeVisible()
    expect(await page.evaluate(texto => JSON.parse(localStorage.getItem('farpi_store_v1') ?? '{}').listItems
      .filter((i: { text: string }) => i.text === texto).length, texto)).toBe(1)
  }
  await expect(page.getByText('Se añadirán 2 a «Farmacia»:')).toHaveCount(0)
})

test('una transcripción larga permite separar y guardar los productos sin perder los nuevos', async ({ page }) => {
  await conVoz(page, 'necesito arroz kombucha huevos papel de cocina ah y también flor de saúco boquerones')
  await page.goto('/lists')
  await page.getByText('Farmacia', { exact: true }).first().click()
  await page.getByRole('button', { name: 'Dictar con la voz' }).click()
  await expect(page.getByText('Se añadirán 5 a «Farmacia»:')).toBeVisible()

  await page.getByRole('button', { name: 'Corregir lo dictado' }).click()
  const correccion = page.getByRole('textbox', { name: 'Escribe un producto por línea' })
  const original = 'Arroz\nKombucha\nHuevos\nPapel de cocina\nFlor de saúco boquerones'
  await expect(correccion).toHaveValue(original)
  await correccion.fill(original.replace('saúco boquerones', 'saúco\nBoquerones'))
  await page.getByRole('button', { name: 'Aplicar corrección' }).click()
  await page.getByRole('button', { name: 'Añadir 6', exact: true }).click()

  await expect(page.getByRole('button', { name: 'Boquerones', exact: true })).toBeVisible()
  await page.reload()
  const nombres = await page.evaluate((): string[] => {
    const items: ListItem[] = JSON.parse(localStorage.getItem('farpi_store_v1') ?? '{}').listItems ?? []
    return items.filter(item => item.list_id === 'l2').map(item => item.text)
  })
  expect(nombres).toEqual(expect.arrayContaining(['Arroz', 'Kombucha', 'Huevos', 'Papel de cocina', 'Flor de saúco', 'Boquerones']))
  expect(nombres).not.toContain('Flor de saúco boquerones')
})

test('un dictado general recupera productos de varias listas y permite añadir uno nuevo', async ({ page }) => {
  const pan = { ...db.listItems[0], id: 'pan', list_id: 'l1', text: 'Pan de molde', completed: true, quantity: 2 }
  const gasas = { ...pan, id: 'gasas', list_id: 'l2', text: 'Gasas estériles' }
  const alcoholCompra = { ...pan, id: 'alcohol-compra', text: 'Alcohol' }
  const alcoholFarmacia = { ...alcoholCompra, id: 'alcohol-farmacia', list_id: 'l2' }
  await page.addInitScript(productos => {
    const clave = 'farpi_store_v1'
    if (!localStorage.getItem(clave)) localStorage.setItem(clave, JSON.stringify({ _v: 20, listItems: productos }))
  }, [pan, gasas, alcoholCompra, alcoholFarmacia])
  await conVoz(page, ['pan de molde y también gasas esteriles', 'también alcohol', 'ah y también mandarinas y miel'])
  await page.goto('/lists')
  await page.getByRole('button', { name: 'Dictar productos', exact: true }).click()
  const dialogo = page.getByRole('dialog', { name: 'Dictar productos' })
  await expect(dialogo.getByText('Compra · Vuelve a «Hace falta»')).toBeVisible()
  await expect(dialogo.getByText('Farmacia · Vuelve a «Hace falta»')).toBeVisible()
  const destinoNuevo = dialogo.getByRole('combobox', { name: 'Lista para «Mandarinas»' })
  await expect(destinoNuevo).toHaveValue('')
  await expect(destinoNuevo).toContainText('Elige una lista')
  await expect(dialogo.getByRole('status')).toHaveText('2 se añadirán · 2 sin lista')
  await expect(dialogo.getByRole('button', { name: 'Añadir 2', exact: true })).toBeDisabled()
  await dialogo.getByRole('combobox', { name: 'Producto para «Alcohol»' }).selectOption({ label: 'Alcohol en Farmacia' })
  await destinoNuevo.selectOption({ label: 'Compra' })
  await expect(dialogo.getByRole('status')).toHaveText('4 se añadirán · 1 sin lista')
  await dialogo.getByRole('combobox', { name: 'Lista para «Miel»' }).selectOption({ label: 'Omitir este producto' })
  await expect(dialogo.getByRole('status')).toHaveText('4 se añadirán · 1 omitido')
  await dialogo.getByRole('button', { name: 'Añadir 4', exact: true }).click()
  await expect(dialogo).toHaveAttribute('inert', '')
  await page.reload()
  const productos = await page.evaluate((): ListItem[] =>
    JSON.parse(localStorage.getItem('farpi_store_v1') ?? '{}').listItems ?? [])
  expect(productos).toHaveLength(5)
  expect(productos).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: pan.id, list_id: 'l1', completed: false, quantity: 2 }),
    expect.objectContaining({ id: gasas.id, list_id: 'l2', completed: false }),
    expect.objectContaining({ id: alcoholFarmacia.id, list_id: 'l2', completed: false }),
    expect.objectContaining({ id: alcoholCompra.id, list_id: 'l1', completed: true }),
    expect.objectContaining({ text: 'Mandarinas', list_id: 'l1', completed: false }),
  ]))
})

test('la pantalla general también cruza listas sin reconocimiento de voz', async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'SpeechRecognition')
    Reflect.deleteProperty(window, 'webkitSpeechRecognition')
  })
  await page.goto('/lists')
  await page.getByRole('button', { name: 'Dictar productos', exact: true }).click()
  const dialogo = page.getByRole('dialog', { name: 'Dictar productos' })
  await expect(dialogo.getByRole('combobox')).toHaveCount(0)
  await dialogo.getByRole('textbox', { name: 'Productos' }).fill('pan de molde y gasas estériles')
  await dialogo.getByRole('button', { name: 'Revisar productos' }).click()
  await dialogo.getByRole('button', { name: 'Añadir 2', exact: true }).click()
  await expect(dialogo).toHaveAttribute('inert', '')
  await expect(page.getByRole('button', { name: /Farmacia.*Gasas estériles/ })).toBeVisible()
})

test('dictar en una lista enseña los ítems y los guarda al confirmar', async ({ page }) => {
  await conVoz(page, ['Añade ibuprofeno', 'tiritas', 'vendas'])
  await page.goto('/lists')
  await page.waitForTimeout(700)
  await page.getByText('Farmacia').first().click()

  await page.getByRole('button', { name: 'Dictar con la voz' }).click()
  await expect(page.getByText('Se añadirán 3 a «Farmacia»:')).toBeVisible()
  // Nada se ha guardado todavía.
  await expect(page.getByRole('button', { name: 'Tiritas', exact: true })).toHaveCount(0)

  await page.getByRole('button', { name: 'Añadir 3' }).click()
  for (const item of ['Ibuprofeno', 'Tiritas', 'Vendas']) {
    await expect(page.getByRole('button', { name: item, exact: true })).toBeVisible()
  }
})

test('descartar lo dictado no guarda nada', async ({ page }) => {
  await conVoz(page, 'ibuprofeno y tiritas')
  await page.goto('/lists')
  await page.waitForTimeout(700)
  await page.getByText('Farmacia').first().click()

  await page.getByRole('button', { name: 'Dictar con la voz' }).click()
  await page.getByRole('button', { name: 'Descartar' }).click()
  await expect(page.getByText('Se añadirán 2 a «Farmacia»:')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Tiritas', exact: true })).toHaveCount(0)
})

test('decir la lista al final manda los ítems a esa lista', async ({ page }) => {
  await conVoz(page, 'zumo de piña y cereales a la compra')
  await page.goto('/lists')
  await page.waitForTimeout(700)
  await page.getByText('Farmacia').first().click()

  await page.getByRole('button', { name: 'Dictar con la voz' }).click()
  await expect(page.getByText('Se añadirán 2 a «Compra»:')).toBeVisible()
  await page.getByRole('button', { name: 'Añadir 2' }).click()

  await page.goto('/lists')
  await page.waitForTimeout(700)
  await page.getByText('Compra', { exact: true }).first().click()
  await expect(page.getByRole('main').getByRole('button', { name: 'Cereales', exact: true }).first()).toBeVisible()
  await expect(page.getByRole('main').getByRole('button', { name: 'Zumo de piña', exact: true }).first()).toBeVisible()
})

test('dictar un plan rellena el título, el día y la hora, y no guarda solo', async ({ page }) => {
  await conVoz(page, 'Dentista mañana a las 5 de la tarde')
  await page.goto('/calendar')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()

  await page.getByRole('button', { name: 'Dictar con la voz' }).click()
  await expect(page.locator('#event-title')).toHaveValue('Dentista')
  await expect(page.locator('#event-start')).toHaveValue('17:00')

  const manana = new Date()
  manana.setDate(manana.getDate() + 1)
  const esperado = `${manana.getFullYear()}-${String(manana.getMonth() + 1).padStart(2, '0')}-${String(manana.getDate()).padStart(2, '0')}`
  await expect(page.locator('#event-date')).toHaveValue(esperado)

  // El formulario sigue abierto: hay que revisarlo y pulsar «Apuntar».
  await expect(page.getByRole('button', { name: 'Apuntar', exact: true })).toBeVisible()
})

// Un reconocedor que **no avanza solo**: el test es quien dice cuándo abre el micrófono,
// cuándo oye voz y cuándo acaba, para comprobar que el botón dice en qué momento está.
// Es lo que se pidió desde un móvil real: no se sabía cuándo empezaba ni cuándo acababa.
async function conVozAMano(page: Page) {
  await page.addInitScript(() => {
    class ReconocimientoManual {
      lang = ''
      interimResults = false
      continuous = false
      onresult: ((e: unknown) => void) | null = null
      onerror: ((e: unknown) => void) | null = null
      onend: (() => void) | null = null
      onaudiostart: (() => void) | null = null
      onspeechstart: (() => void) | null = null
      onspeechend: (() => void) | null = null
      onaudioend: (() => void) | null = null
      constructor() { (window as unknown as Record<string, unknown>).__reco = this }
      start() {}
      stop() { const w = window as unknown as { __paradas?: number }; w.__paradas = (w.__paradas ?? 0) + 1 }
    }
    const w = window as unknown as Record<string, unknown>
    w.webkitSpeechRecognition = ReconocimientoManual
    w.SpeechRecognition = ReconocimientoManual
  })
}

const avisar = (page: Page, evento: string, dato?: unknown) =>
  page.evaluate(([e, d]) => {
    const r = (window as unknown as { __reco: Record<string, ((x?: unknown) => void) | null> }).__reco
    r[e as string]?.(d)
  }, [evento, dato] as const)

test('el botón de dictar es un micro sin texto y cambia según el momento: abriendo, grabando, oyendo y procesando', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await conVozAMano(page)
  await page.goto('/lists')
  await page.getByText('Farmacia', { exact: true }).first().click()
  const boton = page.getByRole('button', { name: /^(Dictar con la voz|Abriendo el micrófono|Habla ahora|Te oigo|Procesando)/ })

  await expect(boton).toHaveAttribute('aria-label', 'Dictar con la voz')
  // Sin palabras: lo único visible es el icono.
  await expect(boton).toHaveText('')
  await boton.click()
  // Pedido pero aún sin grabar: hablar ahora perdería el principio.
  await expect(boton).toHaveAttribute('aria-label', 'Abriendo el micrófono… espera un momento')
  await expect(boton).toHaveAttribute('aria-pressed', 'false')
  await expect(boton.locator('.animate-spin')).toBeVisible()

  await avisar(page, 'onaudiostart')
  await expect(boton).toHaveAttribute('aria-label', 'Habla ahora · toca para terminar')
  await expect(boton).toHaveAttribute('aria-pressed', 'true')
  await expect(boton.locator('.animate-pulse')).toBeVisible()
  await expect(boton).toHaveText('')

  await avisar(page, 'onspeechstart')
  await expect(boton).toHaveAttribute('aria-label', 'Te oigo · toca para terminar')

  // En una lista, una pausa no es el final: sigue grabando.
  await avisar(page, 'onspeechend')
  await expect(boton).toHaveAttribute('aria-label', 'Habla ahora · toca para terminar')
  await expect(boton).toHaveAttribute('aria-pressed', 'true')

  await avisar(page, 'onspeechstart')
  await boton.click()
  await expect(boton).toHaveAttribute('aria-label', 'Procesando lo que has dicho…')
  await expect(boton).toBeDisabled()

  await avisar(page, 'onresult', { results: [[{ transcript: 'linterna y pilas' }]] })
  await avisar(page, 'onend')
  await expect(boton).toHaveAttribute('aria-label', 'Dictar con la voz')
  await expect(boton).toBeEnabled()
  await expect(page.getByText('Se añadirán 2 a «Farmacia»:')).toBeVisible()
})

test('si el dictado acaba sin texto lo dice, y arrepentirse al abrir no es un error', async ({ page }) => {
  await conVozAMano(page)
  await page.goto('/lists')
  await page.getByText('Farmacia', { exact: true }).first().click()
  const boton = page.getByRole('button', { name: /^(Dictar con la voz|Abriendo el micrófono|Habla ahora|Te oigo|Procesando)/ })

  // Acaba sin una palabra y sin que el navegador avise de ningún error.
  await boton.click()
  await avisar(page, 'onaudiostart')
  await avisar(page, 'onend')
  await expect(page.getByText('No he oído nada. Prueba otra vez.')).toBeVisible()

  // Tocar mientras todavía abre es arrepentirse: vuelve a reposo y no dice «no he oído».
  await boton.click()
  await expect(page.getByText('No he oído nada. Prueba otra vez.')).toHaveCount(0)
  await boton.click()
  await expect(boton).toHaveAttribute('aria-label', 'Dictar con la voz')
  await expect(page.getByText('No he oído nada. Prueba otra vez.')).toHaveCount(0)
})

test('cerrar el sheet del plan mientras se dicta apaga el micrófono y no escribe nada después', async ({ page }) => {
  await conVozAMano(page)
  await page.goto('/calendar')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  await page.getByRole('button', { name: 'Dictar con la voz' }).click()
  await avisar(page, 'onaudiostart')
  await expect(page.getByRole('button', { name: /^Habla ahora/ })).toBeVisible()

  await page.getByRole('dialog', { name: 'Apuntar en el calendario' }).getByRole('button', { name: 'Cerrar', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Apuntar en el calendario' })).toHaveAttribute('inert', '')
  // Se le dijo al navegador que parase: el piloto del micrófono se apaga.
  await expect.poll(() => page.evaluate(() => (window as unknown as { __paradas?: number }).__paradas ?? 0)).toBe(1)

  // Y si el navegador aún entregara algo, ya no hay nadie escuchando.
  await avisar(page, 'onresult', { results: [[{ transcript: 'dentista mañana' }]] })
  await avisar(page, 'onend')
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  await expect(page.locator('#event-title')).toHaveValue('')
  await expect(page.getByRole('button', { name: 'Dictar con la voz' })).toBeVisible()
})

test('el micrófono no se queda abierto: se corta al ocultarse la página y a los 60 segundos', async ({ page }) => {
  await page.clock.install()
  await conVozAMano(page)
  await page.goto('/lists')
  await page.getByText('Farmacia', { exact: true }).first().click()
  const paradas = () => page.evaluate(() => (window as unknown as { __paradas?: number }).__paradas ?? 0)
  const boton = page.getByRole('button', { name: /^(Dictar con la voz|Abriendo el micrófono|Habla ahora|Te oigo|Procesando)/ })

  // La app pasa a segundo plano: se descarta y no queda nada escuchando.
  await boton.click()
  await avisar(page, 'onaudiostart')
  await expect(boton).toHaveAttribute('aria-label', /^Habla ahora/)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(boton).toHaveAttribute('aria-label', 'Dictar con la voz')
  expect(await paradas()).toBe(1)
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }) })

  // Un olvido: se deja grabando y se pasan los 60 segundos. Se le dice que pare.
  await boton.click()
  await avisar(page, 'onaudiostart')
  await page.clock.fastForward(59_000)
  expect(await paradas()).toBe(1)
  await page.clock.fastForward(2_000)
  await expect(boton).toHaveAttribute('aria-label', 'Procesando lo que has dicho…')
  expect(await paradas()).toBe(2)
})

// «Añadir compra»: el micro va en la **fila del ítem**, a la derecha del campo (24-12-2026), y no como un botón suelto
// debajo del campo y de las sugerencias.
test('en «Añadir a Compra» el micro está en la misma fila que el campo del ítem', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await conVoz(page, 'leche')
  await page.goto('/home')
  await page.getByRole('button', { name: 'Apuntar algo', exact: true }).click()
  await page.getByRole('dialog', { name: '¿Qué quieres apuntar?' }).getByRole('button', { name: 'Algo en Compra' }).click()
  const hoja = page.getByRole('dialog', { name: 'Añadir a Compra' })
  await expect(hoja).toBeVisible()
  await page.waitForTimeout(600) // acaba de subir el sheet: se mide ya quieto
  const campo = await hoja.locator('#item-text').boundingBox()
  const micro = await hoja.getByRole('button', { name: 'Dictar con la voz' }).boundingBox()
  expect(campo && micro).toBeTruthy()
  // Misma fila (se solapan en vertical), el micro a la derecha del campo y sin salirse de la pantalla.
  expect(micro!.y).toBeLessThan(campo!.y + campo!.height)
  expect(campo!.y).toBeLessThan(micro!.y + micro!.height)
  expect(micro!.x).toBeGreaterThanOrEqual(campo!.x + campo!.width)
  expect(micro!.x + micro!.width).toBeLessThanOrEqual(390)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
