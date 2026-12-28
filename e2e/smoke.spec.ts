import { test, expect } from '@playwright/test'
import { abrirBloque, elegirVista } from './vistas'
import { cabecera, concepto, final, finFichero, movimiento } from './n43-fixture'
import { cabeceraBbva, filaBbva, xlsx } from './xlsx-fixture'

// Smoke mínimo en modo demo: login demo → /home con datos mock.

// La portada enseña capturas de la app de verdad, generadas por
// `scripts/gen-capturas.mjs`. Si alguien renombra una pantalla y no vuelve a
// lanzarlo, el archivo deja de existir y la portada se queda con huecos: el
// navegador no avisa de una imagen rota, así que se pregunta por `naturalWidth`.
test('la portada enseña el acceso y las capturas cargan', async ({ page }) => {
  await page.goto('/')

  // El formulario de verdad está en la propia portada desde el 01-09-2026, así
  // que aquí se ve lo mismo que en `/auth/login`: en modo demo, el aviso de que
  // no hay Supabase detrás. Que salga **este** cartel y no un botón es la
  // prueba de que la portada monta `AuthCard` y no una copia suya.
  await expect(page.locator('#entrar').getByText('Modo local activo')).toBeVisible()

  await expect(page.locator('#entrar').getByText('Crea tu cuenta', { exact: true })).toBeVisible()
  await expect(page.locator('#entrar')).toHaveCount(1)
  await expect(page.locator('header').getByRole('link', { name: 'Entrar', exact: true })).toHaveAttribute('href', '/auth/login')
  const descarga = page.getByRole('link', { name: 'Descárgala en Google Play', exact: true })
  await expect(descarga).toBeVisible()
  await expect(descarga).toHaveAttribute('href', 'https://play.google.com/store/apps/details?id=farpi.app')

  // El enlace de móvil lleva al selector. Al cambiar de vista deben cambiar
  // juntos la imagen y el ejemplo que se lee debajo de ella.
  await page.getByRole('link', { name: 'Ver las pantallas' }).click()
  const ejemplo = page.locator('#asi-se-ve')
  await expect(ejemplo.getByText('Vista previa', { exact: true })).toBeInViewport()
  await expect(ejemplo.getByRole('button', { name: 'Hoy', exact: true })).toBeInViewport()
  for (const [vista, imagen, pie] of [
    ['Hoy', /Pantalla de Inicio/, 'pediatra'],
    ['Compra', /Pantalla de Listas/, 'café y leche'],
    ['Calendario', /Pantalla del mes/, 'María'],
  ] as const) {
    const boton = ejemplo.getByRole('button', { name: vista, exact: true })
    await boton.click()
    await expect(boton).toHaveAttribute('aria-pressed', 'true')
    await expect(ejemplo.locator('figcaption')).toContainText(pie)
    const captura = ejemplo.getByRole('img', { name: imagen })
    await expect(captura).toBeVisible()
    await captura.evaluate((img: HTMLImageElement) => img.decode())
  }

  // Al tocar la captura se amplía la vista seleccionada. Atrás cierra el
  // panel y devuelve el foco al mismo ejemplo sin salir de la portada.
  const miniatura = ejemplo.getByRole('img', { name: /Pantalla del mes/ })
  await miniatura.tap()
  const panel = page.getByRole('dialog', { name: 'Calendario · Vista ampliada' })
  await expect(panel).toBeFocused()
  const ampliada = panel.getByRole('img', { name: /Pantalla del mes/ })
  await expect(ampliada).toBeVisible()
  await ampliada.evaluate((img: HTMLImageElement) => img.decode())
  expect((await ampliada.boundingBox())!.width).toBeGreaterThan((await miniatura.boundingBox())!.width)
  await page.goBack()
  await expect(panel).toHaveAttribute('inert', '')
  await expect(ejemplo.getByRole('button', { name: 'Ampliar · Calendario' })).toBeFocused()

  // El botón principal lleva al registro de esta página, sin perder el contexto.
  await page.getByRole('link', { name: 'Crear mi familia', exact: true }).first().click()
  await expect(page).toHaveURL(/#entrar$/)
  await expect(page.locator('#entrar').getByText('Crea tu cuenta', { exact: true })).toBeInViewport()

  await page.getByText('Leer la historia', { exact: true }).click()
  await expect(page.locator('#por-que a[href^="mailto:"]')).toBeVisible()
  await page.getByText('¿Quién ve lo que apuntamos?', { exact: true }).click()
  await expect(page.getByText(/Las personas con cuenta en vuestra familia/)).toBeVisible()
})

test('la pantalla de login muestra el modo demo', async ({ page }) => {
  await page.goto('/auth/login')
  await expect(page.getByText('Modo local activo')).toBeVisible()
})

test('el registro directo pone la tarjeta de acceso antes de la presentación en móvil', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/auth/login?modo=registro')

  const titulo = page.getByRole('heading', { level: 1, name: 'Crea tu cuenta' })
  const presentacion = page.getByText('¿Qué tenemos que saber hoy en casa?', { exact: true })
  await expect(titulo).toBeInViewport()
  expect((await titulo.boundingBox())!.y).toBeLessThan(160)
  await expect(presentacion).toBeHidden()

  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(presentacion).toBeVisible()
  await expect(titulo).toBeVisible()
})

test('home carga con datos demo y la navegación inferior', async ({ page }) => {
  await page.goto('/home')

  // La cabecera dice en qué pantalla estás, y en Inicio también (04-09-2026):
  // era la única de la app donde ponía "Farpi" en vez del nombre de la sección.
  await expect(page.getByRole('heading', { level: 1, name: 'Inicio' })).toBeVisible()

  // La navegación inferior está presente con sus secciones.
  await expect(page.getByRole('link', { name: 'Inicio' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Comidas' })).toBeVisible()

  // Documentos ya no es una pastilla de la barra (28-08-2026): está en "Más",
  // la sexta, con Ajustes. Es además el único camino a Ajustes en móvil desde
  // que la cabecera no lleva icono de cuenta, así que se comprueba entero.
  await expect(page.getByRole('link', { name: 'Docs' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Más', exact: true }).click()
  const mas = page.getByRole('dialog', { name: 'Más' })
  // Y en este orden, que también se decidió: Cumpleaños va encima de Documentos,
  // que entre las cuatro es la que menos se abre. La última fila de una lista es
  // el sitio de lo que menos se usa, no el de lo último que se añadió.
  const enMas = ['Finanzas', 'Notas', 'Cumpleaños', 'Documentos', 'Ajustes']
  for (const [i, fila] of enMas.entries()) {
    await expect(mas.getByRole('link').nth(i)).toHaveAccessibleName(fila)
  }
  await mas.getByRole('link', { name: 'Documentos' }).click()
  await expect(page).toHaveURL(/\/docs/)
  await page.goBack()

  // El saludo abre la tarjeta del día y depende de la hora, así que vale
  // cualquiera de los tres. Se pinta ya en el navegador: en el HTML servido no
  // está, porque /home se prerenderiza.
  await expect(page.getByText(/Buenos días|Buenas tardes|Buenas noches/).first()).toBeVisible()
})

test('el sheet de tareas abre como diálogo con campos etiquetados', async ({ page }) => {
  await page.goto('/tasks')
  await page.getByRole('button', { name: 'Nueva tarea' }).click()

  const dialog = page.getByRole('dialog', { name: 'Nueva tarea' })
  await expect(dialog).toBeVisible()

  // Los campos se localizan por su etiqueta (label ↔ input asociados).
  await expect(dialog.getByRole('textbox', { name: 'Tarea', exact: true })).toBeVisible()
  await expect(dialog.getByRole('textbox', { name: 'Notas', exact: true })).toBeVisible()

  // Escape cierra el diálogo (pasa a estado inert).
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveAttribute('inert', '')
})

// El botón atrás del sistema cierra el sheet y no saca de la pantalla: en una TWA de
// Android, sin esto, «atrás» tiraba de la app con un formulario a medio escribir.
test('el botón atrás cierra el sheet abierto y se queda en la pantalla', async ({ page }) => {
  await page.goto('/home')
  await page.goto('/tasks')
  await page.getByRole('button', { name: 'Nueva tarea' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nueva tarea' })
  await expect(dialog).toBeVisible()

  await page.goBack()
  await expect(dialog).toHaveAttribute('inert', '')
  await expect(page).toHaveURL(/\/tasks$/)

  // Cerrarlo con la X no deja una entrada de más: el siguiente atrás ya sale de /tasks.
  await page.getByRole('button', { name: 'Nueva tarea' }).click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  await expect(dialog).toHaveAttribute('inert', '')
  await page.waitForTimeout(300)
  await page.goBack()
  await expect(page).toHaveURL(/\/home$/)
})

// El sheet de tareas se cierra cuando la tarea **ya se ha guardado**. Se cerraba al
// pulsar, y con la red caída lo escrito se perdía: el aviso salía con el sheet
// cerrado y había que volver a teclearla. El fallo se fuerza haciendo que el mock
// no pueda crear el id, que es lo primero que hace al guardar.
test('si una tarea no se guarda, el sheet sigue abierto con lo escrito', async ({ page }) => {
  await page.goto('/tasks')
  await page.getByRole('button', { name: 'Nueva tarea' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nueva tarea' })
  await dialog.getByRole('textbox', { name: 'Tarea', exact: true }).fill('Comprar cortinas')

  await page.evaluate(() => { crypto.randomUUID = () => { throw new Error('sin conexión') } })
  await dialog.getByRole('button', { name: 'Crear tarea' }).click()

  // Sigue abierto, con el texto, y el botón vuelve a estar pulsable.
  await expect(page.getByText('No se ha guardado')).toBeVisible()
  await expect(dialog).not.toHaveAttribute('inert', '')
  await expect(dialog.getByRole('textbox', { name: 'Tarea', exact: true })).toHaveValue('Comprar cortinas')
  await expect(dialog.getByRole('button', { name: 'Crear tarea' })).toBeEnabled()
  await expect(page.getByText('Comprar cortinas')).toHaveCount(0) // no está en la lista: el campo no cuenta como texto

  // Con la red de vuelta, el mismo botón guarda y ahora sí cierra.
  await page.evaluate(() => { delete (crypto as { randomUUID?: unknown }).randomUUID })
  await dialog.getByRole('button', { name: 'Crear tarea' }).click()
  await expect(dialog).toHaveAttribute('inert', '')
  await expect(page.getByText('Comprar cortinas')).toBeVisible()
})

// Lo que se apunta en una nota se pega en otro sitio: la clave del wifi, un
// teléfono. Al editarla hay un botón que copia lo escrito en el campo, y en una
// nota nueva, donde no hay nada que copiar, no está.
test('una nota se puede copiar entera al editarla', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/notes')

  await page.getByRole('button', { name: 'Nueva nota' }).click()
  const alta = page.getByRole('dialog', { name: 'Nueva nota' })
  await expect(alta.getByRole('button', { name: 'Copiar contenido' })).toHaveCount(0)
  await alta.getByRole('textbox', { name: 'Título' }).fill('Alarma del garaje')
  await alta.getByRole('textbox', { name: /Contenido/ }).fill('Red: ALARMA_G\nClave: tortuga-azul-42')
  await alta.getByRole('button', { name: 'Crear nota' }).click()

  await page.getByRole('button', { name: 'Editar la nota «Alarma del garaje»' }).click()
  const edicion = page.getByRole('dialog', { name: 'Editar nota' })
  await edicion.getByRole('button', { name: 'Copiar contenido' }).click()
  await expect(edicion.getByRole('button', { name: 'Copiado' })).toBeVisible()
  // El portapapeles de Windows guarda los saltos como \r\n: se compara sin esa diferencia del sistema.
  const copiado = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')
  expect(copiado).toBe('Red: ALARMA_G\nClave: tortuga-azul-42')
})

// Copiar sin entrar a editar (27-12-2026): la tarjeta se lee y se copia tal cual, y no se abre ningún formulario.
test('una nota se copia desde su tarjeta, sin abrir el formulario', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/notes')
  const tarjeta = page.getByRole('article', { name: 'Wifi de casa' })
  await expect(tarjeta).toBeVisible()
  await tarjeta.getByRole('button', { name: 'Copiar la nota «Wifi de casa»' }).click()
  await expect(tarjeta.getByText('Copiada')).toBeVisible()
  // Ningún sheet abierto: copiar no pasa por el formulario.
  await expect(page.locator('[role="dialog"]:not([inert])')).toHaveCount(0)
  const copiado = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')
  expect(copiado).toBe('Red: FARPI_2G\nClave: casa-tranquila-2026')
})

// Lo que apunta otra persona se ve sin recargar. La otra persona es aquí otra
// pestaña del mismo navegador: en modo demo comparten `localStorage`, y la app
// vuelve a leerlo antes de refrescar. El minuto se adelanta con el reloj del
// test en vez de esperarlo.
test('lo que apunta otra persona aparece sin recargar la pantalla', async ({ page, context }) => {
  await page.clock.install()
  await page.goto('/tasks')
  await expect(page.getByText('Sacar la basura')).toBeVisible()

  const otra = await context.newPage()
  await otra.goto('/tasks')
  await otra.getByRole('button', { name: 'Nueva tarea' }).click()
  const alta = otra.getByRole('dialog', { name: 'Nueva tarea' })
  await alta.getByRole('textbox', { name: 'Tarea', exact: true }).fill('Llamar al fontanero')
  await alta.getByRole('button', { name: 'Crear tarea' }).click()
  await expect(otra.getByText('Llamar al fontanero')).toBeVisible()

  // Todavía no ha pasado el minuto: esta pantalla sigue como estaba.
  await expect(page.getByText('Llamar al fontanero')).toHaveCount(0)

  await page.clock.fastForward(65_000)
  await expect(page.getByText('Llamar al fontanero')).toBeVisible()
})

// Finanzas, Documentos y Ajustes se refrescan solos solo mientras se está en ellos:
// dos adultos apuntando gastos a la vez tienen que verse sin recargar.
test('un gasto que apunta otra persona aparece en Finanzas sin recargar', async ({ page, context }) => {
  await page.clock.install()
  await page.goto('/finances')
  await page.getByRole('button', { name: 'Nuevo apunte', exact: true }).waitFor()

  const otra = await context.newPage()
  await otra.goto('/finances')
  await otra.getByRole('button', { name: 'Nuevo apunte', exact: true }).click()
  const alta = otra.getByRole('dialog', { name: 'Nuevo apunte', exact: true })
  await otra.locator('#expense-amount').fill('25')
  await otra.locator('#expense-description').fill('Cena en grupo')
  await alta.getByRole('button', { name: 'Apuntar gasto', exact: true }).click()
  await expect(alta).toHaveAttribute('inert', '')

  await expect(page.getByText('Cena en grupo')).toHaveCount(0)
  await page.clock.fastForward(65_000)
  await expect(page.getByText('Cena en grupo').first()).toBeVisible()
})

// Un apunte de Finanzas se borra de un toque y se recupera con su importe y su concepto.
test('un apunte eliminado se puede recuperar con su importe', async ({ page }) => {
  await page.goto('/finances')
  await page.getByRole('button', { name: 'Nuevo apunte', exact: true }).click()
  const alta = page.getByRole('dialog', { name: 'Nuevo apunte', exact: true })
  await page.locator('#expense-amount').fill('12,34')
  await page.locator('#expense-description').fill('Gasto efímero')
  await alta.getByRole('button', { name: 'Apuntar gasto', exact: true }).click()
  await expect(alta).toHaveAttribute('inert', '')

  await page.getByText('Gasto efímero').first().click()
  await page.getByRole('dialog', { name: 'Editar apunte' }).getByRole('button', { name: 'Eliminar' }).click()
  await expect(page.getByText('Gasto efímero')).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Apunte eliminado')

  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.getByText('Gasto efímero').first()).toBeVisible()
  await expect(page.getByText('12,34').first()).toBeVisible()
})

// Y un presupuesto pedido, con su estado.
test('un presupuesto pedido eliminado se puede recuperar', async ({ page }) => {
  await page.goto('/finances')
  await page.getByRole('tab', { name: 'Presupuestos' }).click()
  await page.getByRole('button', { name: 'Nuevo presupuesto pedido' }).click()
  const alta = page.getByRole('dialog', { name: 'Nuevo presupuesto' })
  await page.locator('#quote-title').fill('Reforma del trastero')
  await page.locator('#quote-provider').fill('Carpintería Ruiz')
  await page.locator('#quote-amount').fill('850')
  await alta.getByRole('button', { name: 'Apuntar presupuesto' }).click()
  await expect(page.getByText('Reforma del trastero').first()).toBeVisible()

  await page.getByText('Carpintería Ruiz').first().click()
  await page.getByRole('dialog', { name: 'Editar presupuesto' }).getByRole('button', { name: 'Eliminar presupuesto' }).click()
  await expect(page.getByText('Reforma del trastero')).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Presupuesto eliminado')

  await page.getByRole('button', { name: 'Deshacer', exact: true }).click()
  await expect(page.getByText('Reforma del trastero').first()).toBeVisible()
})

// El alta de un presupuesto (24-12-2026): «¿Cómo está?» es un desplegable y va en la misma fila que «Cuánto».
test('el presupuesto nuevo lleva «Cómo está» como desplegable, en la fila de «Cuánto»', async ({ page }) => {
  await page.goto('/finances')
  await page.getByRole('tab', { name: 'Presupuestos' }).click()
  await page.getByRole('button', { name: 'Nuevo presupuesto pedido' }).click()
  const alta = page.getByRole('dialog', { name: 'Nuevo presupuesto' })
  await page.waitForTimeout(600)
  const estado = alta.getByRole('combobox', { name: 'Cómo está' })
  await expect(estado).toBeVisible()
  expect(await estado.locator('option').allTextContents()).toEqual(['Pedido', 'Aceptado', 'Descartado'])
  const [e, c] = await Promise.all([estado.boundingBox(), page.locator('#quote-amount').boundingBox()])
  expect(Math.abs(e!.y - c!.y), 'en la misma fila').toBeLessThan(6)
  expect(e!.x, 'a la derecha de «Cuánto»').toBeGreaterThan(c!.x + c!.width - 1)
  expect(e!.height).toBeGreaterThanOrEqual(44)

  // Lo elegido se guarda.
  await page.locator('#quote-title').fill('Toldo del patio')
  await page.locator('#quote-provider').fill('Toldos Pérez')
  await page.locator('#quote-amount').fill('620')
  await estado.selectOption('aceptado')
  await alta.getByRole('button', { name: 'Apuntar presupuesto' }).click()
  await page.getByText('Toldos Pérez').first().click()
  await page.waitForTimeout(600)
  await expect(page.getByRole('dialog', { name: 'Editar presupuesto' }).getByRole('combobox', { name: 'Cómo está' })).toHaveValue('aceptado')
})

// «¿Qué me toca a mí?»: con tareas de más de una persona, una fila de chips filtra
// por quién las tiene. En los datos de demo hay de Carlos (que es quien está
// dentro), de María, de Cris y de toda la casa.
test('las tareas se pueden filtrar por persona, y «Mías» es la de quien está dentro', async ({ page }) => {
  await page.goto('/tasks')
  const filtro = page.getByRole('group', { name: 'Filtrar por persona' })
  await expect(filtro).toBeVisible()
  await expect(page.getByText('Poner una lavadora')).toBeVisible() // de María

  await filtro.getByRole('button', { name: 'Mías' }).click()
  await expect(page.getByText('Llamar al seguro del coche')).toBeVisible() // de Carlos
  await expect(page.getByText('Poner una lavadora')).toHaveCount(0)
  await expect(page.getByText('Sacar la basura')).toHaveCount(0) // de nadie: es de la casa

  // Las de nadie en concreto se llaman «Compartidas», no «Familia»: al lado de «Todas» se leían igual.
  await expect(filtro.getByRole('button', { name: 'Familia' })).toHaveCount(0)
  await filtro.getByRole('button', { name: 'Compartidas' }).click()
  await expect(page.getByText('Sacar la basura')).toBeVisible()
  await expect(page.getByText('Llamar al seguro del coche')).toHaveCount(0)

  await filtro.getByRole('button', { name: 'Todas' }).click()
  await expect(page.getByText('Poner una lavadora')).toBeVisible()
  await expect(page.getByText('Llamar al seguro del coche')).toBeVisible()
})

// Quién marcó una tarea como hecha, escrito en ella. Antes se guardaba y no se
// enseñaba en ninguna parte.
test('una tarea completada dice quién la hizo', async ({ page }) => {
  await page.goto('/tasks')
  await page.getByRole('button', { name: 'Nueva tarea' }).click()
  const alta = page.getByRole('dialog', { name: 'Nueva tarea' })
  await alta.getByRole('textbox', { name: 'Tarea', exact: true }).fill('Regar el jardín')
  await alta.getByRole('button', { name: 'Crear tarea' }).click()
  await expect(alta).toHaveAttribute('inert', '')

  // El botón de marcar se llama igual en todas las filas: se coge el de la de esta tarea.
  const fila = page.getByText('Regar el jardín').locator('xpath=ancestor::div[contains(@class, "rounded-2xl")][1]')
  await fila.getByRole('button', { name: 'Marcar "Regar el jardín" como completada' }).click()
  await page.getByRole('button', { name: /^Completadas/ }).click()
  await expect(page.getByText('Hecha por Carlos').first()).toBeVisible()
})

// Una serie semanal ya no obliga a poner fecha de fin y admite «una semana sí y
// otra no». Sin fin no es infinito: cada ocurrencia es una fila, así que se
// apuntan las 52 semanas del tope, y el formulario lo dice antes de guardar.
test('un evento se repite cada dos semanas y sin fecha de fin', async ({ page }) => {
  await page.goto('/calendar')
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Apuntar en el calendario' })
  await sheet.locator('#event-title').fill('Recoger a los abuelos')
  await sheet.locator('#event-date').fill('2027-03-01') // lunes
  await sheet.getByRole('button', { name: 'Cada semana' }).click()
  await sheet.getByRole('button', { name: '2 semanas' }).click()

  // Sin fecha de fin: lo dice, y cuenta bien. 52 semanas desde el lunes 1 son 27 lunes alternos.
  await expect(sheet.getByText('una semana sí y otra no')).toBeVisible()
  await expect(sheet.getByText('durante las próximas 52 semanas')).toBeVisible()
  await expect(sheet.getByText('Se crearán 27 eventos.')).toBeVisible()
  await sheet.locator(GUARDAR_EVENTO).click()

  const fechas: string[] = await page.evaluate(() =>
    (JSON.parse(localStorage.getItem('farpi_store_v1') ?? '{}').events ?? [])
      .filter((e: { title: string }) => e.title === 'Recoger a los abuelos')
      .map((e: { start_at: string }) => e.start_at.slice(0, 10))
      .sort())
  expect(fechas).toHaveLength(27)
  expect(fechas[0]).toBe('2027-03-01')
  // Todas a catorce días de la anterior, y todas lunes.
  const dias = fechas.map(f => Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10)) / 86_400_000)
  expect(dias.slice(1).map((d, i) => d - dias[i]).every(paso => paso === 14)).toBe(true)
  expect(fechas.every(f => new Date(f + 'T12:00:00').getDay() === 1)).toBe(true)
})

// La semana de Comidas en el móvil eran los siete días desde hoy y no había más:
// planificar la semana que viene era imposible desde el móvil. Ahora se pasa de
// semana en las dos direcciones, y «Volver a hoy» solo sale estando en otra.
test('en el móvil se puede pasar de semana en Comidas y volver a hoy', async ({ page }) => {
  await page.goto('/meals')
  await page.getByRole('button', { name: 'Esta semana', exact: true }).click()
  const rango = page.locator('p[aria-live="polite"]')
  const hoy = await rango.innerText()
  await expect(page.getByRole('button', { name: 'Volver a hoy' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Semana siguiente' }).click()
  await expect(rango).not.toHaveText(hoy)
  const siguiente = await rango.innerText()
  await expect(page.getByRole('button', { name: 'Volver a hoy' })).toBeVisible()

  // La fila con los tres controles es la más apretada: a 390 px no desborda.
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

  // Y hacia atrás: dos semanas menos son la anterior a hoy, distinta de las dos.
  await page.getByRole('button', { name: 'Semana anterior' }).click()
  await page.getByRole('button', { name: 'Semana anterior' }).click()
  await expect(rango).not.toHaveText(hoy)
  await expect(rango).not.toHaveText(siguiente)

  await page.getByRole('button', { name: 'Volver a hoy' }).click()
  await expect(rango).toHaveText(hoy)
  await expect(page.getByRole('button', { name: 'Volver a hoy' })).toHaveCount(0)
})

// El nombre de cada día de la semana del móvil es `NombreDelDia`, el mismo del listado de escritorio (27-12-2026): hoy
// lleva «Hoy» detrás y en el salmón de hoy (`hoy-strong`, como en Inicio, el calendario y Tareas), y los demás días no.
test('en la semana de Comidas del móvil, hoy lleva «Hoy» detrás de su nombre y en salmón', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-17T14:00:00'))
  await page.goto('/meals')
  await page.getByRole('button', { name: 'Esta semana', exact: true }).click()
  const hoy = page.locator('main p').filter({ hasText: /^Miércoles 17/ })
  await expect(hoy).toHaveText(/^Miércoles 17\s*Hoy$/)
  await expect(hoy).toHaveCSS('color', 'rgb(138, 74, 55)')
  await expect(page.locator('main p').filter({ hasText: /^Jueves 18/ })).toHaveText('Jueves 18')
  // Su cabecera salmón lleva las esquinas de arriba de la tarjeta (16 px menos su borde): cuadrada, las tapaba (28-12-2026).
  const cabecera = hoy.locator('xpath=..')
  await expect(cabecera).toHaveCSS('background-color', 'rgb(243, 226, 219)')
  await expect(cabecera).toHaveCSS('border-top-left-radius', '15px')
  await expect(cabecera).toHaveCSS('border-top-right-radius', '15px')
})

// Pedir el aviso de un evento («30 minutos antes»). Se mira lo guardado y no solo
// la pantalla: lo que el cron lee es la columna, y un selector que enseña «30
// minutos antes» sin guardarlo avisaría a nadie.
test('un plan con hora puede pedir que se avise antes, y se guarda', async ({ page }) => {
  await page.goto('/calendar')
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Apuntar en el calendario' })
  await sheet.locator('#event-title').fill('Pediatra de aviso')
  await sheet.locator('#event-date').fill('2027-04-12')

  // Sin hora no hay cuándo avisar: pedirlo y guardar dice qué falta.
  await sheet.getByRole('combobox', { name: 'Avisar' }).selectOption('30')
  await sheet.locator(GUARDAR_EVENTO).click()
  await expect(sheet.getByText('Pon la hora de inicio para que el aviso sepa cuándo llegar.')).toBeVisible()

  await sheet.locator('#event-start').fill('10:30')
  await sheet.locator(GUARDAR_EVENTO).click()
  await expect(sheet).toHaveAttribute('inert', '')

  const guardado = await page.evaluate(() =>
    (JSON.parse(localStorage.getItem('farpi_store_v1') ?? '{}').events ?? [])
      .find((e: { title: string }) => e.title === 'Pediatra de aviso'))
  expect(guardado.remind_before_minutes).toBe(30)
})

// El micro y el aviso no ocupan filas propias (24-12-2026): el micro va a la derecha del título y el aviso es una
// campana al final de la fila de la hora. Se mide que comparten fila y que miden lo que se puede tocar.
test('en el sheet de un plan, el micro va con el título y el aviso con la hora, sin filas propias', async ({ page }) => {
  await page.addInitScript(() => {
    const R = class { start() {} stop() {} abort() {} addEventListener() {} }
    Object.assign(window, { webkitSpeechRecognition: R, SpeechRecognition: R })
  })
  await page.goto('/calendar')
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Apuntar en el calendario' })
  // El sheet entra deslizándose: se mide cuando ha dejado de moverse.
  await expect.poll(async () => (await sheet.locator('#event-title').boundingBox())?.y, { timeout: 5000 }).toBeLessThan(800)
  await page.waitForTimeout(500)
  const caja = async (l: ReturnType<typeof sheet.locator>) => (await l.boundingBox())!
  const mismaFila = (a: { y: number; height: number }, b: { y: number; height: number }) => a.y < b.y + b.height && b.y < a.y + a.height

  const titulo = await caja(sheet.locator('#event-title'))
  const micro = await caja(sheet.getByRole('button', { name: 'Dictar con la voz' }))
  expect(mismaFila(titulo, micro), 'el micro va en la fila del título').toBe(true)
  expect(micro.x, 'y a su derecha').toBeGreaterThanOrEqual(titulo.x + titulo.width - 0.5)
  expect(micro.width).toBeGreaterThanOrEqual(44)
  expect(micro.height).toBeGreaterThanOrEqual(44)

  const fin = await caja(sheet.locator('#event-end'))
  const campana = await caja(sheet.getByRole('combobox', { name: 'Avisar' }))
  expect(mismaFila(fin, campana), 'la campana va en la fila de la hora').toBe(true)
  expect(campana.x, 'y a la derecha del fin').toBeGreaterThanOrEqual(fin.x + fin.width - 0.5)
  expect(campana.width).toBeGreaterThanOrEqual(44)
  expect(campana.height).toBeGreaterThanOrEqual(44)
  // La hora sigue pudiéndose escribir con la campana al lado: los dos campos caben en su columna.
  expect(fin.width, 'el campo de la hora no se queda estrecho').toBeGreaterThanOrEqual(110)

  // Sin aviso la campana está apagada; con aviso se tinta y la fila de abajo lo dice.
  const aviso = sheet.getByRole('combobox', { name: 'Avisar' })
  await expect(sheet.getByText('Le llega a quien tenga los avisos activados en Ajustes.')).toHaveCount(0)
  await aviso.selectOption('30')
  await expect(sheet.getByText('Le llega a quien tenga los avisos activados en Ajustes.')).toBeVisible()
  await aviso.selectOption('')
  await expect(sheet.getByText('Le llega a quien tenga los avisos activados en Ajustes.')).toHaveCount(0)
})

test('el aviso no se ofrece en un evento de todo el día ni en un cumpleaños', async ({ page }) => {
  await page.goto('/calendar')
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Apuntar en el calendario' })
  await expect(sheet.getByRole('combobox', { name: 'Avisar' })).toBeVisible()

  // Todo el día: no hay hora de la que restar.
  await sheet.getByRole('switch').click()
  await expect(sheet.getByRole('combobox', { name: 'Avisar' })).toHaveCount(0)
  await sheet.getByRole('switch').click()
  await expect(sheet.getByRole('combobox', { name: 'Avisar' })).toBeVisible()

  // Un cumpleaños ocupa el día entero y ya lo cuenta el resumen de las siete.
  await sheet.locator('#event-kind').selectOption('cumple')
  await expect(sheet.getByRole('combobox', { name: 'Avisar' })).toHaveCount(0)
})

test('un aviso pedido y luego pasado a «todo el día» se guarda sin aviso', async ({ page }) => {
  await page.goto('/calendar')
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Apuntar en el calendario' })
  await sheet.locator('#event-title').fill('Cambia de idea')
  await sheet.locator('#event-date').fill('2027-04-13')
  await sheet.locator('#event-start').fill('09:00')
  await sheet.getByRole('combobox', { name: 'Avisar' }).selectOption('60')
  await sheet.getByRole('switch').click() // ahora es de todo el día
  await sheet.locator(GUARDAR_EVENTO).click()
  await expect(sheet).toHaveAttribute('inert', '')

  const guardado = await page.evaluate(() =>
    (JSON.parse(localStorage.getItem('farpi_store_v1') ?? '{}').events ?? [])
      .find((e: { title: string }) => e.title === 'Cambia de idea'))
  expect(guardado.all_day).toBe(true)
  expect(guardado.remind_before_minutes).toBeNull()
})

// «Hoy» en el mes es la celda entera en azul claro, no solo el número. Se mira el
// color calculado y no la clase: es lo que ve quien mira, y una clase que Tailwind no
// genera (un token mal escrito) pasaría un test de clases y dejaría la celda en blanco.
test('hoy se marca con la celda entera en salmón claro', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-06-17T14:00:00') })
  await page.goto('/calendar')
  await elegirVista(page, 'Mes')
  const hoy = page.locator('button[aria-label*="17 de junio"]').first()
  await expect(hoy.locator('xpath=..')).toHaveCSS('background-color', 'rgb(243, 226, 219)')
  // Y solo esa: el resto de celdas del mes siguen sin relleno.
  await expect(page.locator('button[aria-label*="16 de junio"]').first().locator('xpath=..'))
    .not.toHaveCSS('background-color', 'rgb(243, 226, 219)')
  // El número ya no lleva disco propio: el relleno es de la celda.
  await expect(hoy.locator('span').first()).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
})

// Hoy es el mismo salmón en todo el calendario, no solo en el mes: la agenda dice «17» en
// salmón fuerte, y en las vistas Día y Semana la columna de hoy va tintada. Se mira el color
// calculado (un token que Tailwind no genera dejaría el elemento sin color).
test('hoy es salmón también en la agenda y en la vista Semana', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-06-17T14:00:00') })
  await page.goto('/calendar')
  // Agenda: la fecha de hoy en salmón fuerte (`hoy-strong`).
  await page.locator('header button[aria-haspopup="menu"]').click()
  await page.getByRole('menuitemradio').first().click()
  const hoy = page.getByText('Hoy', { exact: true }).first()
  await expect(hoy).toBeVisible()
  await expect(page.locator('li', { hasText: 'Pediatra de Cris' }).locator('span[aria-hidden]').first())
    .toHaveCSS('color', 'rgb(138, 74, 55)')

  // Semana: la columna de hoy lleva fondo y el resto no.
  await page.locator('header button[aria-haspopup="menu"]').click()
  await page.getByRole('menuitemradio').nth(2).click()
  const columna = page.locator('[data-hoy="1"]').first()
  await expect(columna).toBeVisible()
  await expect(columna).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
})

// Lo que ya ha pasado se ve más apagado, con el mismo color. Con el reloj a las 14:00 del
// 17 de junio, el pediatra de las 10:30 ha pasado y la reunión de las 18:30 no; y un evento
// de un día anterior ha pasado sea la hora que sea. Se comprueba el atributo `data-pasado`
// y no la opacidad, para que el test no dependa de un valor de color que se ajusta a ojo.
test('los eventos que ya han pasado se marcan como pasados, y los que faltan no', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-06-17T14:00:00') })
  await page.goto('/calendar')
  await elegirVista(page, 'Mes')
  const pediatra = page.getByRole('button', { name: /Pediatra de Cris/ }).first()
  const reunion = page.getByRole('button', { name: /Reunión de vecinos/ }).first()
  await expect(pediatra).toHaveAttribute('data-pasado', 'true')
  await expect(reunion).not.toHaveAttribute('data-pasado', 'true')

  // Un día anterior: todo lo suyo ha pasado.
  await page.getByRole('button', { name: /8 de junio/ }).first().click()
  await expect(page.getByRole('button', { name: /ITV del coche/ }).first()).toHaveAttribute('data-pasado', 'true')

  // Y el título pasa al gris, no a un tono que se pierda: sigue siendo legible.
  await expect(page.getByRole('button', { name: /ITV del coche/ }).first().locator('span').nth(1))
    .toHaveCSS('color', 'rgb(110, 104, 97)')
})

// Los dos crons se llaman sin sesión —Vercel el de las siete, Supabase el de cada
// evento—, así que el proxy los tiene que dejar pasar por el prefijo `/api/cron/` y
// el `CRON_SECRET` es su única defensa. Aquí se comprueba lo que se puede sin base
// real: que la ruta existe, que **no** se manda a nadie al login (un 307 con un
// `fetch` que lo sigue parece un 200) y que sin el secreto correcto no atiende.
for (const ruta of ['/api/cron/reminders', '/api/cron/event-reminders']) {
  test(`${ruta} no atiende sin el secreto y no redirige al login`, async ({ request }) => {
    const sinNada = await request.get(ruta, { maxRedirects: 0 })
    // 503 si el servidor no tiene CRON_SECRET, 401 si lo tiene: las dos son un no.
    expect([401, 503]).toContain(sinNada.status())

    const conOtro = await request.get(ruta, { maxRedirects: 0, headers: { Authorization: 'Bearer secreto-que-no-es' } })
    expect([401, 503]).toContain(conOtro.status())
  })
}

// Crear una familia de más y volver a cerrarla, que es el caso por el que se
// añadió el borrado: se crea una por probar y hasta ahora no había forma de
// quitarla. El sheet la borra y la app salta sola a la que queda.
test('una familia creada se puede eliminar y la app vuelve a la anterior', async ({ page }) => {
  await page.goto('/settings')

  // En móvil Ajustes abre en el índice de secciones; la familia está en la
  // primera fila.
  await page.getByRole('link', { name: 'Familia' }).click()

  await page.getByRole('button', { name: '+ Nueva familia' }).click()
  await page.getByPlaceholder('Nombre de la familia').fill('Familia de prueba')
  await page.getByRole('button', { name: 'Crear', exact: true }).click()

  // Al crearla se queda activa: sale en la tarjeta de arriba y, ya con dos, en
  // la lista para cambiar de familia.
  await expect(page.getByText('Familia de prueba')).toHaveCount(2)

  const original = 'Familia de Carlos, María y Cris'
  await page.getByRole('button', { name: original, exact: true }).click()
  await expect(page.getByRole('button', { name: /Familia de Carlos, María y Cris activa/i })).toBeVisible()
  await page.getByRole('button', { name: 'Familia de prueba', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: /Familia de prueba activa/i })).toBeVisible()

  await page.getByRole('button', { name: 'Editar familia' }).click()
  const edicion = page.getByRole('dialog', { name: 'Editar familia' })
  await edicion.getByRole('button', { name: 'Eliminar familia' }).click()

  // El sheet se convierte en la pregunta: cambia de título y dice lo que se
  // lleva por delante, que es lo que un doble toque no puede contar.
  const pregunta = page.getByRole('dialog', { name: 'Eliminar familia' })
  await expect(pregunta.getByText(/No se puede deshacer/)).toBeVisible()

  // Y cancelar devuelve el formulario tal como estaba, con el nombre puesto.
  await pregunta.getByRole('button', { name: 'Cancelar' }).click()
  await expect(edicion.getByLabel('Nombre')).toHaveValue('Familia de prueba')

  await edicion.getByRole('button', { name: 'Eliminar familia' }).click()
  // El botón nombra la familia que se borra: la acción y su destino, juntos.
  await pregunta.getByRole('button', { name: 'Sí, borrar «Familia de prueba» con todo' }).click()

  await expect(page.getByText('Familia de prueba')).toHaveCount(0)
  await expect(page.getByText(original)).toBeVisible()
})

// El segundo eje de la agenda. Se prueba en el navegador y no en unitarios
// —el reparto ya lo cubre `agruparPorPersona`— porque lo que puede romperse
// aquí es el montaje: que las secciones se llamen como la persona y que la
// etiqueta de quién es desaparezca de las filas cuando el rótulo ya lo dice.
test('la agenda se puede agrupar por persona', async ({ page }) => {
  await page.goto('/calendar')
  await elegirVista(page, 'Agenda')

  const porPersona = page.getByRole('button', { name: 'Por persona' })
  await expect(porPersona).toHaveAttribute('aria-pressed', 'false')
  await porPersona.click()
  await expect(porPersona).toHaveAttribute('aria-pressed', 'true')

  // Cada persona con algo es una sección con su nombre. La familia de demo
  // tiene tareas repartidas, así que "Familia" y "Carlos" tienen grupo propio.
  await expect(page.getByRole('region', { name: 'Agenda por persona' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Familia' })).toBeVisible()

  // Y dentro ya no se repite de quién es cada línea: la única etiqueta con
  // nombre en el grupo es su propio rótulo. Se cuenta en el de una persona y
  // no en el de la familia, donde lo de todos nunca llevó etiqueta y la cuenta
  // daría uno aunque las filas siguieran diciendo el nombre. Contarlas, además,
  // porque buscar el texto tampoco valdría: el rótulo va en mayúsculas por CSS
  // y una comparación con "Carlos" pasaría sin mirar las filas.
  await expect(page.getByRole('region', { name: 'Carlos' }).locator('.etiqueta-persona')).toHaveCount(1)
})

// El botón de guardar del sheet del calendario, por lo que es y no por lo que
// dice: buscarlo por /Apuntar/ engancharía también el `+` de la cabecera.
const GUARDAR_EVENTO = 'button[type="submit"][form="event-form"]'

/**
 * Los cumpleaños de fuera de casa: la abuela, el amigo del cole.
 *
 * Se prueba en el navegador y no solo en unitarios —`cumplesDeLaCasa` ya cubre
 * la cuenta— porque lo que puede romperse aquí es la costura: que el tipo de
 * evento fuerce la serie anual sin preguntar, que el cumpleaños suba al bloque
 * de la tarjeta de hoy y que **no** salga además como un plan más, que era la
 * forma en que se veía dos veces. Desde el 28-08-2026 su sitio en el calendario
 * es el bloque de debajo del mes, y ni la rejilla ni la agenda lo enseñan.
 */
test('un cumpleaños de fuera se apunta y sube a la tarjeta de hoy', async ({ page }) => {
  const hoy = new Date()
  const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`

  await page.goto('/calendar')
  // El bloque de cumpleaños vive debajo del mes.
  await elegirVista(page, 'Mes')
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  await page.locator('#event-kind').selectOption('cumple')

  // Un cumpleaños no tiene hora, no se asigna a nadie y no pregunta cada cuánto
  // se repite: es anual por definición.
  await expect(page.locator('#event-start')).toHaveCount(0)
  await expect(page.locator('#event-end-date')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Cada año' })).toHaveCount(0)

  await page.locator('#event-title').fill('Abuela Carmen')
  await page.locator('#event-birth-year').fill('1949')
  await page.locator('#event-date').fill(iso)
  await page.locator(GUARDAR_EVENTO).click()

  // Un cumpleaños no es un plan, así que no baja a la lista: sale en su propio
  // bloque debajo del mes, al lado de "Vacaciones y descansos".
  // El bloque nace plegado: el título dice que hay uno y se abre quien quiera.
  await expect(page.getByRole('heading', { name: /Cumpleaños/ })).toBeVisible()
  await abrirBloque(page, 'Cumpleaños')
  const enElBloque = page.getByRole('button', { name: /Editar el cumpleaños de Abuela Carmen/ })
  await expect(enElBloque).toBeVisible()
  await expect(enElBloque).toContainText('hoy')

  // Y en la agenda no está: la lista contesta qué hay que hacer, y felicitar a
  // la abuela no ocupa una hora del jueves.
  await elegirVista(page, 'Agenda')
  await expect(page.getByText('Abuela Carmen').locator('visible=true')).toHaveCount(0)

  // Y en Inicio va arriba, con la edad que cumple, no en la lista de planes.
  await page.goto('/home')
  const anos = hoy.getFullYear() - 1949
  await expect(page.getByText(`Hoy Abuela Carmen cumple ${anos} años`)).toBeVisible()
})

// **Un cumpleaños con año de nacimiento lo conserva** al editarlo: el campo sale relleno, se edita el título
// y la edad se queda. La abuela de los datos de demo nació en 1958 y cumple el 22 de junio.
test('un cumpleaños con año de nacimiento lo conserva al editarlo y Inicio sigue diciendo la edad', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-22T10:00:00'))
  await page.goto('/home')
  await expect(page.getByText(/cumple 68 años/)).toBeVisible()

  await page.goto('/birthdays')
  await page.getByRole('button', { name: /Editar el cumpleaños de Cumpleaños de la abuela Marisa/ }).click()
  await expect(page.getByRole('dialog', { name: 'Editar lo apuntado' })).toBeVisible()
  await expect(page.locator('#event-birth-year')).toHaveValue('1958')
  await page.locator('#event-title').fill('Abuela Marisa Ruiz')
  await page.locator(GUARDAR_EVENTO).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Abuela Marisa Ruiz' })).toContainText('cumple 68 años')
})

// Sin año de nacimiento no hay edad, y la felicitación tiene que seguir
// funcionando: es el caso normal del amigo del cole.
test('un cumpleaños sin año de nacimiento se felicita sin edad', async ({ page }) => {
  const hoy = new Date()
  const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`

  await page.goto('/calendar')
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  await page.locator('#event-kind').selectOption('cumple')
  await page.locator('#event-title').fill('Nico del cole')
  await page.locator('#event-date').fill(iso)
  await page.locator(GUARDAR_EVENTO).click()

  await page.goto('/home')
  await expect(page.getByText('Hoy es el cumple de Nico del cole')).toBeVisible()
})

// Si hoy cumplen varios, Inicio los junta en una tarjeta en vez de apilar una por
// cabeza, y cada fila se toca para cambiarla (26-10-2026).
test('varios cumpleaños de hoy se agrupan en Inicio y se editan al tocarlos', async ({ page }) => {
  const hoy = new Date()
  const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`

  for (const nombre of ['Abuela Carmen', 'Nico del cole']) {
    await page.goto('/calendar')
    await elegirVista(page, 'Mes')
    await page.getByRole('button', { name: 'Apuntar algo', exact: true }).first().click()
    await page.locator('#event-kind').selectOption('cumple')
    await page.locator('#event-title').fill(nombre)
    await page.locator('#event-date').fill(iso)
    await page.locator(GUARDAR_EVENTO).click()
    // El bloque de cumpleaños del calendario confirma que se guardó.
    await expect(page.getByRole('heading', { name: /Cumpleaños/ })).toBeVisible()
  }

  await page.goto('/home')
  await expect(page.getByText('Hoy cumplen años')).toBeVisible()
  // Ya no es una frase por persona.
  await expect(page.getByText('Hoy es el cumple de Nico del cole')).toHaveCount(0)

  await page.getByRole('button', { name: 'Editar el cumpleaños de Nico del cole' }).click()
  await expect(page.locator('#event-title')).toHaveValue('Nico del cole')
})

/**
 * La pantalla de Cumpleaños: los doce meses que vienen, de una vez.
 *
 * Lo que se prueba aquí es lo que no se ve en un unitario. Que la lista **junta
 * los dos orígenes** —Cris sale de su fecha de nacimiento sin que nadie haya
 * apuntado nada, la abuela de un cumpleaños apuntado— y que el `+` abre el
 * sheet del calendario **sin el selector de "Qué es"**: quien entra por aquí ya
 * ha elegido qué está apuntando.
 */
test('los cumpleaños se ven todos juntos y se apuntan desde su pantalla', async ({ page }) => {
  const hoy = new Date()
  const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`

  await page.goto('/birthdays')

  // Cris está sin haber apuntado nada: su cumpleaños se deduce de la fecha de
  // nacimiento que tiene en Ajustes.
  await expect(page.getByText('Cris')).toBeVisible()

  await page.getByRole('button', { name: 'Apuntar un cumpleaños' }).click()
  await expect(page.locator('#event-kind')).toHaveCount(0)
  await page.locator('#event-title').fill('Abuela Carmen')
  await page.locator('#event-date').fill(iso)
  await page.locator(GUARDAR_EVENTO).click()

  // Y baja a la lista, el primero: es hoy.
  const filas = page.getByRole('listitem')
  await expect(filas.filter({ hasText: 'Abuela Carmen' })).toContainText('Hoy')

  // Y se corrige sin salir de aquí: la fila del apuntado abre el mismo sheet,
  // ya en edición. Antes había que ir a buscarlo al bloque del calendario, y
  // solo si caía en el mes que se estuviera mirando.
  await page.getByRole('button', { name: 'Editar el cumpleaños de Abuela Carmen' }).click()
  await expect(page.getByRole('dialog', { name: 'Editar lo apuntado' })).toBeVisible()
  await page.locator('#event-title').fill('Abuela Carmen Ruiz')
  await page.locator('#event-birth-year').fill('1949')
  await page.locator(GUARDAR_EVENTO).click()

  const anos = hoy.getFullYear() - 1949
  await expect(filas.filter({ hasText: 'Abuela Carmen Ruiz' })).toContainText(`cumple ${anos} años`)

  // El de quien es de la casa no abre formulario: no está apuntado en ninguna
  // parte, se deduce de su fecha de nacimiento, y la fila lleva a donde vive.
  await expect(page.getByRole('link', { name: /Cambiar la fecha de nacimiento de Cris/ }))
    .toHaveAttribute('href', '/settings?seccion=familia')

  // Con un tercero aparece el buscador —el umbral es el mismo que en las
  // listas— y la lista ya viene repartida por meses. Lo de los meses se prueba
  // aquí porque `agrupaCumplesPorMes` solo dice qué grupos salen, no que la
  // pantalla los pinte; lo del buscador, porque filtra sobre lo agrupado.
  const dentroDeUnMes = new Date(hoy)
  dentroDeUnMes.setDate(dentroDeUnMes.getDate() + 40)
  const isoLejos = `${dentroDeUnMes.getFullYear()}-${String(dentroDeUnMes.getMonth() + 1).padStart(2, '0')}-${String(dentroDeUnMes.getDate()).padStart(2, '0')}`

  await page.getByRole('button', { name: 'Apuntar un cumpleaños' }).click()
  await page.locator('#event-title').fill('Tío Paco')
  await page.locator('#event-date').fill(isoLejos)
  await page.locator(GUARDAR_EVENTO).click()

  const mesDeHoy = new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(hoy)
  const rotulo = mesDeHoy.charAt(0).toUpperCase() + mesDeHoy.slice(1)
  await expect(page.getByRole('heading', { name: rotulo, exact: true })).toBeVisible()

  // Sin tildes y sin mayúsculas, como en las listas: nadie las escribe al buscar.
  await page.getByRole('searchbox', { name: 'Buscar un cumpleaños por nombre' }).fill('tio paco')
  await expect(filas.filter({ hasText: 'Tío Paco' })).toBeVisible()
  await expect(page.getByText('Abuela Carmen Ruiz')).toHaveCount(0)
})

/**
 * Corregir un cumpleaños apuntado corrige **toda la serie**.
 *
 * Un cumpleaños apuntado son unas veinte filas, una por año. Editar solo la que
 * se abría dejaba el nombre o el día viejos en las demás, y el error salía al año
 * siguiente. Se mira lo guardado y no solo la pantalla: la pantalla enseña la
 * próxima fila, y las otras diecinueve no se ven.
 */
test('corregir un cumpleaños apuntado corrige toda la serie, no una copia', async ({ page }) => {
  const hoy = new Date()
  const mes = String(hoy.getMonth() + 1).padStart(2, '0')
  const dia = (d: number) => String(d).padStart(2, '0')
  const diaOriginal = hoy.getDate() === 15 ? 14 : 15
  const diaNuevo = diaOriginal + 2

  await page.goto('/birthdays')
  await page.getByRole('button', { name: 'Apuntar un cumpleaños' }).click()
  await page.locator('#event-title').fill('Tía Rosa')
  await page.locator('#event-date').fill(`${hoy.getFullYear()}-${mes}-${dia(diaOriginal)}`)
  await page.locator(GUARDAR_EVENTO).click()

  const guardadas = () => page.evaluate<{ titulo: string, fecha: string, grupo: string | null }[]>(() =>
    (JSON.parse(localStorage.getItem('farpi_store_v1') ?? '{}').events ?? [])
      .filter((e: { title: string }) => e.title.startsWith('Tía Rosa'))
      .map((e: { title: string, start_at: string, recurrence_group_id: string | null }) => ({
        titulo: e.title,
        fecha: e.start_at.slice(0, 10),
        grupo: e.recurrence_group_id,
      })))

  const antes = await guardadas()
  expect(antes.length).toBeGreaterThan(5)

  await page.getByRole('button', { name: 'Editar el cumpleaños de Tía Rosa' }).click()
  await page.locator('#event-title').fill('Tía Rosa Pérez')
  await page.locator('#event-date').fill(`${hoy.getFullYear()}-${mes}-${dia(diaNuevo)}`)
  await page.locator(GUARDAR_EVENTO).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Tía Rosa Pérez' })).toBeVisible()

  const despues = await guardadas()
  // Ninguna fila se pierde, ninguna se queda con el nombre viejo, y todas caen el día nuevo…
  expect(despues.length).toBe(antes.length)
  expect(despues.every(e => e.titulo === 'Tía Rosa Pérez')).toBe(true)
  expect(new Set(despues.map(e => e.fecha.slice(5))).size).toBe(1)
  expect(despues[0].fecha.slice(5)).toBe(`${mes}-${dia(diaNuevo)}`)
  // …cada una en su año, y siguen siendo una sola serie.
  expect(new Set(despues.map(e => e.fecha.slice(0, 4))).size).toBe(despues.length)
  expect(new Set(despues.map(e => e.grupo)).size).toBe(1)
})

/**
 * Pasar de mes con el dedo.
 *
 * Se prueba en el navegador porque lo que puede romperse es justo lo que no se
 * ve en un unitario: que el gesto llegue a React desde dentro de la rejilla y
 * que un desliz vertical —el de leer la pantalla— no cambie de mes por el
 * camino.
 *
 * Los eventos táctiles se fabrican a mano: Playwright sabe tocar, pero no
 * arrastrar un dedo, y `touchstart`/`touchend` con la posición inicial y final
 * es exactamente lo que mira `useSwipe`.
 */
async function desliza(page: import('@playwright/test').Page, dx: number, dy: number) {
  await page.evaluate(({ dx, dy }) => {
    // Cualquier cosa de dentro de la rejilla vale: el gesto sube por burbujeo
    // hasta el contenedor que lo escucha.
    const dentro = document.querySelector('.grid.grid-cols-7')
    if (!dentro) throw new Error('no se encontró la rejilla del mes')
    const caja = dentro.getBoundingClientRect()
    const x = caja.left + caja.width / 2
    const y = caja.top + caja.height / 2
    const dedo = (cx: number, cy: number) =>
      new Touch({ identifier: 1, target: dentro, clientX: cx, clientY: cy })

    dentro.dispatchEvent(new TouchEvent('touchstart', {
      bubbles: true, touches: [dedo(x, y)], targetTouches: [dedo(x, y)], changedTouches: [dedo(x, y)],
    }))
    dentro.dispatchEvent(new TouchEvent('touchend', {
      bubbles: true, touches: [], targetTouches: [], changedTouches: [dedo(x + dx, y + dy)],
    }))
  }, { dx, dy })
}

test('el mes se pasa arrastrando el dedo', async ({ page }) => {
  await page.goto('/calendar')
  await elegirVista(page, 'Mes')
  const titulo = page.getByRole('heading', { level: 2 }).first()
  const agosto = await titulo.textContent()

  // Llevarse el mes hacia la izquierda trae el siguiente, como pasar una hoja.
  await desliza(page, -120, 0)
  await expect(titulo).not.toHaveText(agosto!)

  // Y hacia la derecha, el anterior: se vuelve a donde se estaba.
  await desliza(page, 120, 0)
  await expect(titulo).toHaveText(agosto!)

  // Bajar por la pantalla no es pasar de mes. Es el gesto que comparten los dos
  // y el que hay que dejar en paz.
  await desliza(page, 0, -150)
  await expect(titulo).toHaveText(agosto!)
})

/**
 * Elegir un día en la rejilla del mes tiene que **contestar algo**.
 *
 * Antes no contestaba: la idea era que la agenda de abajo se deslizara hasta el
 * día, pero esa lista arranca en hoy y solo pinta días con algo, así que un día
 * pasado —o uno futuro vacío— dejaba el número marcado y nada más. Se prueban
 * los dos casos que fallaban: el día de atrás y el día sin nada.
 */
test('elegir un día del mes enseña qué hay ese día', async ({ page }) => {
  await page.goto('/calendar')
  await elegirVista(page, 'Mes')

  // Un día cualquiera que no sea hoy. El 3 y el 4 están siempre en la rejilla y,
  // en el demo, no tienen nada apuntado; se coge el que no caiga hoy.
  //
  // El día se elegía a pelo y era el 3, con este mismo comentario al lado: así
  // que el 3 de cada mes el test pinchaba **hoy** y luego comprobaba que el panel
  // de hoy no sale, que es justo lo que la app hace bien. Fallaba un día de cada
  // treinta, y el aviso llegaba en la pasada previa al commit de otra cosa.
  const diaSuelto = new Date().getDate() === 3 ? 4 : 3
  await page.locator(`button[aria-label*="${diaSuelto} de"]`).first().click()
  const panel = page.getByRole('region', { name: /Qué hay el/ })
  await expect(panel).toBeVisible()
  await expect(panel.getByText('Nada apuntado.')).toBeVisible()

  // El panel no lleva botón de apuntar (26-10-2026): para eso está el `+` de la
  // cabecera, que apunta en el día elegido.
  await expect(panel.getByRole('button', { name: /Apuntar algo/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Apuntar algo', exact: true }).first().click()
  await expect(page.getByRole('dialog', { name: 'Apuntar en el calendario' })).toBeVisible()
  await page.keyboard.press('Escape')

  // Y en móvil sale también con hoy elegido (28-09-2026): la agenda ya no va
  // debajo del mes, así que el panel es la única respuesta y va siempre en el
  // mismo sitio. Lo que viene está a un toque, en la vista Agenda.
  await page.getByRole('button', { name: /hoy|,/ }).first().waitFor({ state: 'attached' })
  const hoy = new Date()
  await page.locator(`button[aria-label*="${hoy.getDate()} de"]`).first().click()
  await expect(panel).toBeVisible()
  await expect(page.getByText('Elige un día para ver qué tiene.')).toBeHidden()
  await page.getByRole('button', { name: 'Ver todo lo que viene' }).click()
  await expect(page.locator('header button[aria-haspopup="menu"]')).toHaveText(/Agenda/)
})

/**
 * Los días de los meses vecinos se ven en gris **y se pueden tocar**
 * (28-09-2026): llevan a su mes con el día elegido, desde donde se apunta.
 * Junio de 2026 acaba en martes y la última fila incluye el 1 de julio.
 */
test('un día del mes siguiente se toca y lleva a su mes', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-06-17T14:00:00'))
  await page.goto('/calendar')
  await elegirVista(page, 'Mes')
  const cabecera = page.locator('main').getByRole('heading', { level: 2 }).first()
  await expect(cabecera).toHaveText('Jun 2026')
  const celda = page.getByRole('button', { name: /, 1 de julio,/ })
  await celda.click()
  await expect(cabecera).toHaveText('Jul 2026')
  await expect(celda).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('region', { name: 'Qué hay el 1 de julio' })).toBeVisible()
})

/**
 * El selector de vista en móvil es **un botón que despliega las cuatro**, no una
 * banda de pastillas: se comía 48 px de pantalla todo el rato. Lo que se prueba
 * es que abre, que cambia de vista y que se cierra sin elegir nada.
 */
test('el selector de vista despliega y cambia de vista', async ({ page }) => {
  await page.goto('/calendar')
  const selector = page.locator('header button[aria-haspopup="menu"]')
  // El móvil abre en Semana (desde el 23-12-2026; antes, en Mes).
  await expect(selector).toHaveText(/Semana/)

  await selector.click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.getByRole('menuitemradio', { name: 'Agenda', exact: true }).click()
  await expect(page.getByRole('menu')).toBeHidden()
  await expect(selector).toHaveText(/Agenda/)

  // Escape lo cierra sin cambiar nada.
  await selector.click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toBeHidden()
  await expect(selector).toHaveText(/Agenda/)
})

/**
 * La semana, que a 390 px no cabe entera y se recorre a lo ancho.
 *
 * Dos cosas que se rompen solas y no se ven en un unitario:
 *
 * - **El canal de las horas se queda quieto.** Es lo único que dice a qué hora
 *   es un bloque, y depende de un `sticky` que solo funciona si la rejilla mide
 *   lo que su contenido: es un bloque, así que por defecto mide lo que la
 *   pantalla y el canal se iba con el desplazamiento.
 * - **Al pasar de semana, el eje vuelve al principio.** Si no, se llegaba a la
 *   semana siguiente mirando su domingo, sin haber visto el lunes, y el cambio
 *   no se notaba.
 */
test('la semana se recorre a lo ancho sin perder las horas', async ({ page }) => {
  await page.goto('/calendar')
  await elegirVista(page, 'Semana')

  // Por `data-eje` y no por la clase: el filtro de personas también se desliza
  // a lo ancho y estaba antes en la página.
  const eje = page.locator('[data-eje]').first()
  await expect(eje).toBeVisible()
  const canal = eje.locator('.sticky').first()

  // Hasta el final de la semana: el canal sigue pegado al borde izquierdo.
  await eje.evaluate(el => { el.scrollLeft = el.scrollWidth })
  await expect.poll(async () => {
    const [c, s] = await Promise.all([canal.boundingBox(), eje.boundingBox()])
    return Math.round((c?.x ?? 0) - (s?.x ?? 0))
  }).toBe(0)

  // Y al pasar de semana se vuelve al lunes, no al domingo de la siguiente.
  const titulo = page.getByRole('heading', { level: 2 }).first()
  const antes = await titulo.textContent()
  // Dos veces: la semana de al lado tiene hoy, y entonces el eje se coloca en
  // hoy a propósito. La de después ya no, así que empieza por el lunes.
  await page.getByRole('button', { name: /siguiente/i }).click()
  await page.getByRole('button', { name: /siguiente/i }).click()
  await expect(titulo).not.toHaveText(antes!)
  await expect.poll(() => eje.evaluate(el => el.scrollLeft)).toBe(0)
})

/**
 * La ruta que mira el vigía externo. En la suite corre en modo demo, así que lo
 * comprobable aquí es el contrato: que contesta, que no la cachea nadie por el
 * camino y que en demo ni intenta hablar con un Supabase que no existe.
 *
 * Que devuelva 503 cuando Supabase está caído no se puede probar desde aquí
 * —haría falta un Supabase caído—; eso se comprobó a mano contra el build
 * servido, y está contado en `docs/project-status.md` y en el commit que la trajo.
 */
test('la ruta de salud contesta y no se cachea', async ({ request }) => {
  const res = await request.get('/api/salud')

  expect(res.status()).toBe(200)
  expect(res.headers()['cache-control']).toContain('no-store')
  expect(await res.json()).toEqual({ estado: 'demo' })
})

/**
 * El extracto del banco: de un fichero de la Norma 43 a «El día a día».
 *
 * Se prueba en el navegador y no solo en unitarios porque lo que hay que ver es
 * justo lo que no se ve desde `importacion.ts`: que el fichero sube, que la fila
 * que ya está cubierta por un fijo **llega desmarcada y con su motivo escrito**,
 * que lo confirmado aparece luego en la lista del mes, y que volver a subir el
 * mismo fichero no lo apunta otra vez.
 *
 * Ese último caso es el que paga el `import_ref` de la base: sin él, importar
 * dos veces el mismo mes —que es lo que pasa en cuanto alguien pide un rango de
 * fechas solapado— duplicaría todo el extracto sin que nadie lo notara hasta
 * mirar la cuenta del mes.
 */
test('el extracto del banco se revisa antes de apuntarlo, y no entra dos veces', async ({ page }) => {
  const hoy = new Date()
  const aammdd = `${String(hoy.getFullYear()).slice(2)}${String(hoy.getMonth() + 1).padStart(2, '0')}${String(hoy.getDate()).padStart(2, '0')}`

  // Dos movimientos que son los dos casos de la pantalla: una compra, que es un
  // gasto de la casa, y un recibo de 74,00 € que es el fijo «Luz y gas» de la
  // demo, que ya está contado en la plantilla del mes.
  const fichero = [
    cabecera({ desde: aammdd, hasta: aammdd, saldo: 150000 }),
    movimiento({ fecha: aammdd, valor: aammdd, comun: '12', signo: '1', importe: 2345 }),
    concepto('COMPRA EN SUPERMERCADO'),
    movimiento({ fecha: aammdd, valor: aammdd, comun: '03', signo: '1', importe: 7400 }),
    final({ apuntesDebe: 2, totalDebe: 9745, saldo: 150000 - 9745 }),
    finFichero,
  ].join('\n')

  const subir = () => page.locator('input[type="file"]').setInputFiles({
    // Los bancos lo mandan en ISO-8859-1, que es lo que había cuando se escribió
    // la norma: se sube con esa codificación para probar el camino de verdad.
    name: 'extracto.n43', mimeType: 'text/plain', buffer: Buffer.from(fichero, 'latin1'),
  })

  await page.goto('/finances/importar')
  await subir()

  // La compra entra marcada y con la partida que suena por el nombre.
  const compra = page.getByRole('checkbox', { name: /Compra en supermercado/ })
  await expect(compra).toBeChecked()
  await expect(page.getByRole('combobox', { name: /Compra en supermercado/ })).toHaveValue('b1')

  // El recibo no, y dice por qué. Esto es lo que evita contar la luz dos veces.
  await expect(page.getByRole('checkbox', { name: /Recibo domiciliado/ })).not.toBeChecked()
  await expect(page.getByText('Esto suele estar en «Luz y gas» (74,00 €)')).toBeVisible()

  await page.getByRole('button', { name: 'Apuntar 1 movimiento' }).click()
  await expect(page.getByText('Ya están apuntados 1 movimiento')).toBeVisible()

  // Y está en el mes, como un apunte más: desde aquí ya no se distingue de uno
  // tecleado a mano, que es como tiene que ser.
  await page.goto('/finances')
  await expect(page.getByText('Compra en supermercado').first()).toBeVisible()

  // El mismo fichero otra vez: ya no hay nada que apuntar.
  await page.goto('/finances/importar')
  await subir()
  await expect(page.getByText('Ya se apuntó en una importación anterior')).toBeVisible()
  await expect(page.getByRole('button', { name: 'No has marcado ninguno' })).toBeDisabled()
})

/**
 * El `.txt` del Sabadell, que no da la Norma 43, por la misma pantalla.
 *
 * Lo que hay que ver aquí es que el recibo, que en este fichero no trae clave
 * de la AEB y se reconoce por la referencia del acreedor, **sigue llegando
 * desmarcado por el fijo**, y que la tarjeta no aparece en lo que se apuntaría.
 */
test('el .txt del Sabadell se lee igual, sin el número de la tarjeta', async ({ page }) => {
  const hoy = new Date()
  const dia = `${String(hoy.getDate()).padStart(2, '0')}/${String(hoy.getMonth() + 1).padStart(2, '0')}/${hoy.getFullYear()}`

  // Lo más reciente arriba y el saldo que deja cada línea, como lo da el banco.
  const fichero = [
    `${dia}|LUZ Compañía Eléctrica, S.A.|${dia}|-74.00|1402.55|A00000000000|0000001`,
    `${dia}|COMPRA TARJ. 5402XXXXXXXX1111 PANADERIA-OVIEDO|${dia}|-23.45|1476.55||5402__1111`,
  ].join('\n') + '\n'

  await page.goto('/finances/importar')
  await page.locator('input[type="file"]').setInputFiles({
    name: '23092026_0000_0000000000.txt', mimeType: 'text/plain', buffer: Buffer.from(fichero, 'latin1'),
  })

  await expect(page.getByRole('checkbox', { name: /Panaderia-oviedo/ })).toBeChecked()
  await expect(page.getByText(/5402/)).toHaveCount(0)
  // «Dejarlo» a 44 px de alto: medía 40 (28-12-2026). `e2e/movil.spec.ts` no llega aquí, solo sale con un fichero leído.
  expect((await page.getByRole('button', { name: 'Dejarlo', exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44)

  await expect(page.getByRole('checkbox', { name: /LUZ Compañía Eléctrica/ })).not.toBeChecked()
  await expect(page.getByText('Esto suele estar en «Luz y gas» (74,00 €)')).toBeVisible()
})

/**
 * El Excel del BBVA. Lo que no se ve desde los unitarios es que la pantalla
 * pase los **bytes** y no el texto: un `.xlsx` leído como texto es basura, y el
 * error solo aparecería en el navegador.
 */
test('el Excel del BBVA se lee igual, sin la tarjeta entera', async ({ page }) => {
  const hoy = new Date()
  const dia = `${String(hoy.getDate()).padStart(2, '0')}/${String(hoy.getMonth() + 1).padStart(2, '0')}/${hoy.getFullYear()}`

  const libro = xlsx([
    ...cabeceraBbva(),
    filaBbva(dia, 'Adeudo mensual de tarjeta', '4552000011112222', -120, 1286),
    filaBbva(dia, 'Adeudo iberdrola clientes', 'Adeudo nº 2026240002003836', -74, 1406),
  ])

  await page.goto('/finances/importar')
  await page.locator('input[type="file"]').setInputFiles({
    name: 'Últimos movimientos.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: libro,
  })

  await expect(page.getByRole('checkbox', { name: /Adeudo mensual de tarjeta/ })).toBeChecked()
  await expect(page.getByText(/4552/)).toHaveCount(0)

  await expect(page.getByRole('checkbox', { name: /Adeudo iberdrola/ })).not.toBeChecked()
  await expect(page.getByText('Esto suele estar en «Luz y gas» (74,00 €)')).toBeVisible()
})

/**
 * Vaciar «El día a día» de un mes.
 *
 * Lo que hay que comprobar no es que borre —eso es un `delete`— sino **lo que
 * deja en pie**: los apuntes de los demás meses y el plan del mes. Son las dos
 * formas que tiene de salir mal, y las dos son irreversibles, así que valen un
 * test aunque el botón se pulse una vez al año.
 *
 * Lo de los otros meses se mira con el buscador, que cruza los meses: si junio
 * sigue ahí después de vaciar septiembre, el filtro por mes hizo su trabajo.
 */
test('borrar los apuntes del mes no se lleva ni los otros meses ni los fijos', async ({ page }) => {
  await page.goto('/finances')

  // Un apunte en el mes en curso, que es el que se va a borrar.
  await page.getByRole('button', { name: 'Nuevo apunte' }).click()
  await page.locator('#expense-amount').fill('12,34')
  await page.locator('#expense-description').fill('Apunte de prueba')
  await page.getByRole('button', { name: 'Apuntar gasto' }).click()

  // Dentro de la sección y no en la página entera: el sheet cerrado sigue
  // montado y lleva dentro las sugerencias, donde el texto también aparece.
  const diaADia = page.locator('section[aria-label="El día a día"]')
  await expect(diaADia).toContainText('Apunte de prueba')

  // El diálogo dice cuántos y cuánto, que es lo que deja darse cuenta de que el
  // mes abierto no era el que uno creía.
  await page.getByRole('button', { name: 'Borrar los apuntes del mes' }).click()
  await expect(page.getByText('12,34 € de gastos')).toBeVisible()
  await page.getByRole('button', { name: /Sí, borrar/ }).click()

  await expect(diaADia).not.toContainText('Apunte de prueba')
  await expect(diaADia).toContainText('Nada apuntado este mes')

  // Junio sigue entero: el buscador cruza los meses y ahí está.
  const buscador = page.getByLabel('Buscar en los apuntes')
  await buscador.fill('Compra semanal')
  await expect(page.getByText('Compra semanal').first()).toBeVisible()

  // Y el plan tampoco se ha tocado: esto vacía el día a día, no los fijos.
  await buscador.fill('')
  await page.getByRole('tab', { name: 'Fijos' }).click()
  await expect(page.locator('#panel-plantilla')).toContainText('Alquiler')
})

// Tres filas de sobra que se fueron (24-12-2026): en Listas, «Dictar productos» es un micro en la fila del buscador y
// el `+`; en Notas, fijar es una chincheta a la derecha del título. Se mide que comparten fila y que se pueden tocar.
const mismaFila = (a: { y: number; height: number }, b: { y: number; height: number }) => a.y < b.y + b.height && b.y < a.y + a.height

test('en Listas, dictar productos es un micro en la fila del buscador y el +', async ({ page }) => {
  await page.goto('/lists')
  const micro = page.getByRole('button', { name: 'Dictar productos', exact: true })
  await expect(micro).toBeVisible()
  const m = (await micro.boundingBox())!
  const buscador = (await page.getByRole('searchbox').boundingBox())!
  const mas = (await page.getByRole('button', { name: 'Nueva lista' }).boundingBox())!
  expect(mismaFila(buscador, m), 'el micro va en la fila del buscador').toBe(true)
  expect(mismaFila(mas, m), 'y del +').toBe(true)
  expect(m.x, 'entre el buscador y el +').toBeGreaterThanOrEqual(buscador.x + buscador.width - 0.5)
  expect(m.x + m.width).toBeLessThanOrEqual(mas.x + 0.5)
  expect(m.width).toBeGreaterThanOrEqual(44)
  expect(m.height).toBeGreaterThanOrEqual(44)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  // Sigue abriendo el dictado.
  await micro.click()
  await expect(page.getByRole('dialog', { name: 'Dictar productos' })).toBeVisible()
})

test('en Notas, fijar es una chincheta junto al título y se guarda', async ({ page }) => {
  await page.goto('/notes')
  await page.getByRole('button', { name: 'Nueva nota' }).click()
  const hoja = page.getByRole('dialog', { name: 'Nueva nota' })
  await expect.poll(async () => (await hoja.locator('#note-title').boundingBox())?.y, { timeout: 5000 }).toBeLessThan(800)
  await page.waitForTimeout(500)
  const fijar = hoja.getByRole('button', { name: /^Fijar/ })
  const titulo = (await hoja.locator('#note-title').boundingBox())!
  const f = (await fijar.boundingBox())!
  expect(mismaFila(titulo, f), 'la chincheta va en la fila del título').toBe(true)
  expect(f.x).toBeGreaterThanOrEqual(titulo.x + titulo.width - 0.5)
  expect(f.width).toBeGreaterThanOrEqual(44)
  expect(f.height).toBeGreaterThanOrEqual(44)

  await hoja.locator('#note-title').fill('Nota fijada con chincheta')
  await expect(fijar).toHaveAttribute('aria-pressed', 'false')
  await fijar.click()
  await expect(fijar).toHaveAttribute('aria-pressed', 'true')
  await hoja.getByRole('button', { name: 'Crear nota' }).click()
  await expect(hoja).toHaveAttribute('inert', '')

  const guardada = await page.evaluate(() =>
    (JSON.parse(localStorage.getItem('farpi_store_v1') ?? '{}').notes ?? [])
      .find((n: { title: string }) => n.title === 'Nota fijada con chincheta'))
  expect(guardada.pinned).toBe(true)
})

// El formulario de cumpleaños pregunta el día y el año de nacimiento **en una sola fila** a 390 px (24-12-2026): la etiqueta ya
// no dice «(opcional)», que era lo que la partía en dos. Y las filas del bloque del calendario se pueden tocar (≥ 44 px).
test('cumpleaños: día y año de nacimiento en una fila a 390 px y las filas del bloque miden 44 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/calendar')
  await elegirVista(page, 'Mes')
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  await page.locator('#event-kind').selectOption('cumple')
  const hoja = page.locator('[role="dialog"]:not([inert])')
  await expect.poll(async () => (await hoja.locator('#event-date').boundingBox())?.y, { timeout: 5000 }).toBeLessThan(800)
  await page.waitForTimeout(500)

  const dia = (await hoja.locator('#event-date').boundingBox())!
  const ano = (await hoja.locator('#event-birth-year').boundingBox())!
  expect(mismaFila(dia, ano), 'día y año comparten fila').toBe(true)
  expect(Math.abs(dia.height - ano.height), 'mismo alto').toBeLessThanOrEqual(1)
  expect(await hoja.getByText('Año de nacimiento', { exact: true }).count()).toBe(1)
  await expect(hoja.getByText(/Año de nacimiento.*opcional/i)).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  await page.locator('#event-title').fill('Tío Pepe')
  await page.locator('#event-birth-year').fill('1960')
  await page.locator(GUARDAR_EVENTO).click()
  await abrirBloque(page, 'Cumpleaños')
  const fila = page.getByRole('button', { name: /Editar el cumpleaños de Tío Pepe/ })
  await expect(fila).toBeVisible()
  expect((await fila.boundingBox())!.height).toBeGreaterThanOrEqual(44)
})

// Los dos bloques de debajo del mes se pueden tocar a 390 px (24-12-2026): el título que los pliega y, dentro, cada pastilla
// de «Vacaciones y descansos». La suite medía los controles de `/calendar` en su vista inicial, donde estos bloques no salen.
test('vacaciones y descansos: el título y las pastillas miden 44 px y el nombre se alinea con la primera', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/calendar')
  await page.waitForTimeout(900)
  const apuntar = async (kind: string, desde: string, hasta: string) => {
    await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
    await page.locator('#event-kind').selectOption(kind)
    await page.locator('#event-date').fill(desde)
    await page.locator('#event-end-date').fill(hasta)
    await page.getByRole('dialog', { name: 'Apuntar en el calendario' }).getByRole('button', { name: 'Carlos', exact: true }).click()
    await page.waitForTimeout(200)
    await page.locator(GUARDAR_EVENTO).click()
    await page.waitForTimeout(700)
  }
  await apuntar('vacaciones', '2026-08-03', '2026-08-07')
  await apuntar('descanso', '2026-08-11', '2026-08-11')
  await apuntar('descanso', '2026-08-18', '2026-08-19')
  await elegirVista(page, 'Mes')

  for (const titulo of ['Vacaciones y descansos', 'Cumpleaños'] as const) {
    const cabecera = page.getByRole('button', { name: new RegExp(`^${titulo}`) }).first()
    if (await cabecera.count() === 0) continue
    expect((await cabecera.boundingBox())!.height, `el título «${titulo}»`).toBeGreaterThanOrEqual(44)
  }

  await abrirBloque(page, 'Vacaciones y descansos')
  const pastillas = page.getByRole('button', { name: /^Editar .*Carlos/ })
  await expect(pastillas).toHaveCount(3)
  for (let i = 0; i < 3; i++) {
    const caja = (await pastillas.nth(i).boundingBox())!
    expect(caja.height, `pastilla ${i}`).toBeGreaterThanOrEqual(44)
  }
  // El nombre arranca a la altura de la primera pastilla: su centro cae dentro de ella.
  const nombre = (await page.locator('li:has(button[aria-label*="Carlos"]) .etiqueta-persona').first().boundingBox())!
  const primera = (await pastillas.first().boundingBox())!
  expect(Math.abs((nombre.y + nombre.height / 2) - (primera.y + primera.height / 2))).toBeLessThanOrEqual(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

// Compartir ya no es de cada lista, es de la compra entera (24-12-2026): un botón en la cabecera de Listas, en la fila del buscador
// y el `+`, que manda lo que falta de todas en un solo mensaje. Y apuntar, dentro de una lista, está arriba.
test('Listas: compartir manda lo que falta de todas las listas en un solo mensaje', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (datos: { title?: string; text?: string }) => { (window as unknown as { __compartido: unknown }).__compartido = datos },
    })
  })
  await page.goto('/lists')
  const compartir = page.getByRole('button', { name: 'Compartir lo que falta de todas las listas' })
  await expect(compartir).toBeVisible()
  const c = (await compartir.boundingBox())!
  const mas = (await page.getByRole('button', { name: 'Nueva lista' }).boundingBox())!
  expect(mismaFila(c, mas), 'comparte fila con el +').toBe(true)
  expect(c.x + c.width).toBeLessThanOrEqual(mas.x + 0.5)
  expect(c.width).toBeGreaterThanOrEqual(44)
  expect(c.height).toBeGreaterThanOrEqual(44)

  await compartir.click()
  const enviado = await page.evaluate(() => (window as unknown as { __compartido: { text: string } }).__compartido)
  expect(enviado.text).toContain('🛒 Compra\n- ')
  expect(enviado.text, 'cada lista bajo su nombre, separadas por una línea en blanco').toMatch(/\n\n💊 Farmacia\n- /)

  // Dentro de una lista ya no hay botón de compartir.
  await page.getByRole('button', { name: /Compra/ }).first().click()
  await expect(page.getByRole('button', { name: /^Compartir/ })).toHaveCount(0)
})

test('Listas: apuntar algo va arriba de la lista y no en una barra de abajo', async ({ page }) => {
  await page.goto('/lists')
  await page.getByRole('button', { name: /Compra/ }).first().click()
  const campo = page.getByLabel('Apuntar algo en Compra')
  await expect(campo).toBeVisible()
  const barra = (await campo.boundingBox())!
  const titulo = (await page.getByRole('heading', { name: 'Hace falta ahora' }).boundingBox())!
  expect(barra.y, 'el campo va antes que lo que falta').toBeLessThan(titulo.y)
  expect(barra.y, 'y en la mitad de arriba de la pantalla').toBeLessThan(300)

  // Y apuntar sigue funcionando desde ahí: con Intro, y el campo se vacía y conserva el foco.
  await campo.fill('Mantequilla')
  await campo.press('Enter')
  await expect(page.getByText('Mantequilla').first()).toBeVisible()
  await expect(campo).toHaveValue('')
})

test('Tareas: prioridad y repetición son dos desplegables en una sola fila', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/tasks')
  await page.getByRole('button', { name: 'Nueva tarea' }).click()
  const prioridad = page.locator('#task-priority')
  const repeticion = page.locator('#task-recurrence')
  await expect.poll(async () => (await prioridad.boundingBox())?.y, { timeout: 5000 }).toBeLessThan(800)
  await page.waitForTimeout(500)

  await expect(prioridad).toHaveValue('medium')
  await expect(repeticion).toHaveValue('none')
  const p = (await prioridad.boundingBox())!
  const r = (await repeticion.boundingBox())!
  expect(mismaFila(p, r), 'comparten fila').toBe(true)
  expect(p.x + p.width).toBeLessThanOrEqual(r.x + 0.5)
  expect(p.height).toBeGreaterThanOrEqual(44)
  expect(r.height).toBeGreaterThanOrEqual(44)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  // Elegir repetición enseña «Termina el»; volver a «No se repite» lo quita y se guarda lo elegido.
  await expect(page.locator('#task-rec-end')).toHaveCount(0)
  await repeticion.selectOption('weekly')
  await expect(page.locator('#task-rec-end')).toBeVisible()
  await page.locator('#task-title').fill('Tarea con desplegables')
  await prioridad.selectOption('high')
  await page.getByRole('button', { name: 'Crear tarea' }).click()
  await expect(page.getByRole('dialog', { name: 'Nueva tarea' })).toHaveAttribute('inert', '')

  const guardada = await page.evaluate(() =>
    (JSON.parse(localStorage.getItem('farpi_store_v1') ?? '{}').tasks ?? [])
      .find((t: { title: string }) => t.title === 'Tarea con desplegables'))
  expect(guardada.priority).toBe('high')
  expect(guardada.recurrence).toBe('weekly')
})
