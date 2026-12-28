import { test, expect, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { abrirBloque, elegirVista } from './vistas'
import { descifrarCopia, ErrorDeCopia } from '../src/lib/copia-cifrada'

// Recorre las pantallas en modo demo y verifica que cargan sin errores de
// consola ni excepciones no capturadas.

/**
 * Abre el montón de tareas del día en el calendario, si está plegado. Hoy
 * arrastra todo lo atrasado, así que casi siempre pasa de `TAREAS_PARA_PLEGAR`
 * y las tareas viven detrás de una línea de resumen. Es un toque, el mismo que
 * daría cualquiera que entre a marcar algo, y por eso el test lo da en vez de
 * saltárselo por dentro.
 *
 * Es idempotente sin comprobar nada: abierto, el botón pasa a llamarse "Ocultar
 * las tareas" y deja de casar con el patrón.
 */
async function abrirTareasDelDia(raiz: Page | Locator) {
  // El resumen dice "N tareas" o "N tareas atrasadas" según cuántas vayan
  // tarde, así que se busca por la parte que no cambia.
  const resumen = raiz.getByRole('button', { name: /^\d+ tareas/ })
  if (await resumen.count() > 0) await resumen.first().click()
}

async function abrirDetallesDeApunte(page: Page) {
  const detalles = page.locator('#expense-details')
  if (await detalles.getAttribute('open') === null) await detalles.locator('summary').click()
}

/**
 * Se asegura de estar en la vista Mes.
 *
 * Fue la de partida del móvil hasta el 23-12-2026 (ahora abre en Semana; el escritorio
 * sigue abriendo en Mes). Un test no debe depender de cuál sea el valor por defecto hoy,
 * y alguno llega aquí después de haber pasado por otra pestaña.
 */
async function verEnMes(page: Page) {
  await elegirVista(page, 'Mes')
  await page.waitForTimeout(300)
}

/**
 * Los dos tramos de la agenda que se pueden nombrar sin saber en qué día de la
 * semana corre el test. Desde que la agenda es una lista continua (25-08-2026)
 * cada tramo es su propia región, con el mismo nombre que su rótulo visible.
 *
 * "Hoy" y "Mañana" valen siempre: la lista arranca hoy, así que el primer tramo
 * es "Hoy" y el del día siguiente es "Mañana" —también en domingo—. Los demás
 * ("Esta semana", los meses) sí dependen del día, y por eso no se usan aquí.
 *
 * Un tramo sin nada no se pinta, así que estos localizadores pueden no resolver
 * a nada: es justo lo que comprueba el test de la tarea que se muda de día.
 */
function seccionDeHoy(page: Page): Locator {
  return page.getByRole('region', { name: 'Hoy', exact: true })
}

function seccionDeManana(page: Page): Locator {
  return page.getByRole('region', { name: 'Mañana', exact: true })
}

const ROUTES = [
  '/home',
  '/calendar',
  '/tasks',
  '/lists',
  '/meals',
  '/finances',
  '/finances/importar',
  '/notes',
  '/docs',
  '/birthdays',
  '/settings',
  '/auth/login',
  '/privacidad',
  '/borrar-cuenta',
  '/terminos',
]

for (const route of ROUTES) {
  test(`sin errores de consola ni runtime en ${route}`, async ({ page }) => {
    const problems: string[] = []
    page.on('console', msg => {
      if (msg.type() === 'error') problems.push(`console.error: ${msg.text()}`)
    })
    page.on('pageerror', err => problems.push(`pageerror: ${err.message}`))

    await page.goto(route)
    // Deja que el render de cliente y la carga async del store terminen.
    await page.waitForTimeout(800)

    expect(problems, `Problemas en ${route}:\n${problems.join('\n')}`).toEqual([])
  })
}

// Abrir y cerrar el sheet de creación en varias secciones ejercita los
// diálogos y las mutaciones del store sin depender de la bottom nav (que en
// dev queda parcialmente tapada por el indicador de Next.js).
const CREATE_SHEETS = [
  { route: '/tasks', button: 'Nueva tarea', dialog: 'Nueva tarea' },
  { route: '/lists', button: 'Nueva lista', dialog: 'Nueva lista' },
  { route: '/notes', button: 'Nueva nota', dialog: 'Nueva nota' },
  { route: '/finances', button: 'Nuevo apunte', dialog: 'Nuevo apunte' },
  { route: '/docs', button: 'Añadir documento', dialog: 'Añadir documento' },
  { route: '/calendar', button: 'Apuntar algo', dialog: 'Apuntar en el calendario' },
  { route: '/meals', button: 'Añadir comida', dialog: 'Añadir comida' },
]

for (const { route, button, dialog } of CREATE_SHEETS) {
  test(`abrir y cerrar el sheet de creación en ${route} sin errores`, async ({ page }) => {
    const problems: string[] = []
    page.on('console', msg => {
      if (msg.type() === 'error') problems.push(`console.error: ${msg.text()}`)
    })
    page.on('pageerror', err => problems.push(`pageerror: ${err.message}`))

    await page.goto(route)
    // `.first()`: en calendario y comidas el botón de añadir se repite por día.
    await page.getByRole('button', { name: button }).first().click()
    await expect(page.getByRole('dialog', { name: dialog })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)

    expect(problems, `Problemas en ${route}:\n${problems.join('\n')}`).toEqual([])
  })
}

// El callback de los enlaces de correo tiene que entender el fragmento de la
// URL: los enlaces de invitación devuelven la sesión (o el error) ahí, y el
// servidor nunca lo ve. Cuando esto se resolvía en el servidor, una invitación
// caducada dejaba al usuario en /home sin ninguna explicación.
test('el callback explica un enlace caducado en vez de dejar al usuario tirado', async ({ page }) => {
  await page.goto('/auth/callback#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')
  await expect(page.getByText('No hemos podido abrir el enlace')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ir a iniciar sesión' })).toBeVisible()
})

// El texto del error lo pone Farpi, no el enlace: `error_description` lo escribe
// quien manda la URL, y enseñarlo en esta pantalla era prestarle la cara de la app.
test('el callback no enseña el texto que trae el enlace', async ({ page }) => {
  await page.goto('/auth/callback#error=server_error&error_description=Tu+cuenta+est%C3%A1+bloqueada.+Llama+al+900+000+000')
  await expect(page.getByText('No hemos podido abrir el enlace')).toBeVisible()
  await expect(page.getByText('No se ha podido validar el enlace. Pide uno nuevo para continuar.')).toBeVisible()
  await expect(page.getByText(/900 000 000/)).toHaveCount(0)
})

// Un fallo al guardar tiene que verse. Antes el store registraba el error y
// nadie lo mostraba: la operación no ocurría y la app no decía nada.
test('avisa cuando una operación no se ha podido guardar', async ({ page }) => {
  await page.goto('/tasks')
  await page.waitForTimeout(600)

  // El store mock crea los ids con crypto.randomUUID: si falla, la escritura
  // revienta igual que lo haría un corte de red contra Supabase.
  await page.evaluate(() => {
    crypto.randomUUID = () => { throw new Error('Se ha perdido la conexión') }
  })

  await page.getByRole('button', { name: 'Nueva tarea' }).click()
  await page.locator('#task-title').fill('Tarea que no se guardará')
  await page.getByRole('button', { name: 'Crear tarea' }).click()

  await expect(page.getByText('No se ha guardado el cambio')).toBeVisible()
  await expect(page.getByText('Se ha perdido la conexión')).toBeVisible()
  // Y no se ha creado nada a medias.
  await expect(page.getByText('Tarea que no se guardará')).toHaveCount(0)
})

// El buscador de una lista solo aparece cuando hay ítems suficientes para que
// buscar compense; en una lista recién creada estorbaría. Se parte de una lista
// nueva porque las de la demo ya superan el mínimo.
test('el buscador de ítems aparece al crecer la lista y filtra', async ({ page }) => {
  await page.goto('/lists')
  await page.waitForTimeout(700)

  await page.getByRole('button', { name: 'Nueva lista' }).click()
  await page.locator('#list-name').fill('Lista de prueba')
  await page.getByRole('button', { name: 'Crear lista' }).click()
  await page.waitForTimeout(300)
  await page.getByText('Lista de prueba').first().click()

  const buscador = page.getByLabel('Buscar ítems en la lista')
  await expect(buscador).toHaveCount(0)

  const apuntar = page.getByLabel('Apuntar algo en Lista de prueba')
  for (const texto of ['Zumo de naranja', 'Leche entera', 'Galletas']) {
    await apuntar.fill(texto)
    await apuntar.press('Enter')
    await page.waitForTimeout(250)
  }

  await expect(buscador).toBeVisible()
  await buscador.fill('leche')
  await expect(page.getByText('Leche entera')).toBeVisible()
  await expect(page.getByText('Zumo de naranja')).toHaveCount(0)
})

// Asignar a un adulto: hasta la migración 012 solo se podía asignar a hijos, así
// que este test protege que los miembros sigan apareciendo en el selector.
test('un evento se puede asignar a un adulto y se ve quién es', async ({ page }) => {
  await page.goto('/calendar')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()

  const dialogo = page.getByRole('dialog', { name: 'Apuntar en el calendario' })
  await expect(dialogo.getByRole('button', { name: 'Familia', exact: true })).toBeVisible()
  await expect(dialogo.getByRole('button', { name: 'Carlos', exact: true })).toBeVisible()

  // Un título que no exista ya en la demo: desde que hay un "Dentista" apuntado
  // el 10 de junio, buscar por ese nombre engancharía los dos.
  await page.locator('#event-title').fill('Fisioterapeuta')
  await dialogo.getByRole('button', { name: 'María', exact: true }).click()
  await page.getByRole('button', { name: 'Apuntar', exact: true }).click()

  // En la agenda, el evento aparece con el nombre de la persona asignada.
  // (En la celda del día también, pero ahí es un tooltip que solo se ve al pasar
  // el ratón, así que no sirve para comprobarlo.)
  await elegirVista(page, 'Agenda')
  await expect(page.getByRole('button', { name: /Fisioterapeuta/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Fisioterapeuta.*María/ })).toBeVisible()
})

// Vacaciones: un evento de varios días. Cubre que el formulario cambia de forma
// (dos fechas en vez de horas) y que el rango se guarda entero.
test('unas vacaciones ocupan todos los días del rango', async ({ page }) => {
  await page.goto('/calendar')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  await page.locator('#event-kind').selectOption('vacaciones')

  // En vacaciones se piden dos fechas y desaparecen las horas.
  await expect(page.locator('#event-end-date')).toBeVisible()
  await expect(page.locator('#event-start')).toHaveCount(0)

  await page.locator('#event-title').fill('Playa')
  await page.locator('#event-date').fill('2026-08-10')
  await page.locator('#event-end-date').fill('2026-08-16')
  await expect(page.getByRole('button', { name: 'Apuntar 7 días' })).toBeVisible()
  await page.getByRole('button', { name: 'Apuntar 7 días' }).click()
  await page.waitForTimeout(600)

  // La señal aparece en los siete días del rango, no solo en el primero. Se
  // cuenta por la etiqueta del día y no por el tinte, que es decorativo: quien
  // dice que ese día hay vacaciones es el nombre accesible del botón del día, y
  // es además la vía que funciona con el dedo. El `aria-pressed` acota a las
  // celdas del calendario: el bloque de "Vacaciones y descansos" también dice
  // "de vacaciones", y ahí la ausencia sale una sola vez.
  await verEnMes(page)
  await expect(page.locator('[aria-pressed][aria-label*="de vacaciones"]')).toHaveCount(7)

  // Y en el bloque, una vez y con nombre: siete días no son siete filas. El
  // bloque nace plegado, así que primero hay que abrirlo.
  // Por su botón: la agenda, oculta en el móvil con el mes delante, tiene un bloque con el mismo título.
  await expect(page.getByRole('button', { name: /^Vacaciones y descansos/ })).toBeVisible()
  await abrirBloque(page, 'Vacaciones y descansos')
  const bloque = page.getByRole('button', { name: /^Editar [^:]*: Familia de vacaciones/ })
  await expect(bloque).toHaveCount(1)
})

// El rango invertido se rechaza antes de guardar.
test('unas vacaciones no pueden acabar antes de empezar', async ({ page }) => {
  await page.goto('/calendar')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  await page.locator('#event-kind').selectOption('vacaciones')
  await page.locator('#event-title').fill('Imposible')
  await page.locator('#event-date').fill('2026-08-16')
  await page.locator('#event-end-date').fill('2026-08-10')
  await expect(page.getByText('El último día no puede ser anterior al primero')).toBeVisible()
})

// Apuntar dos cosas seguidas es el caso normal de una compra —se abre la nevera
// y se cantan seis—, así que después de cada una el campo tiene que quedarse
// vacío y con el foco puesto. Es justo lo que trajo la barra el 14-09-2026: con
// el sheet había que volver a abrirlo cada vez.
test('la barra de apuntar se vacía y se queda lista para lo siguiente', async ({ page }) => {
  await page.goto('/lists')
  await page.waitForTimeout(700)
  await page.getByText('Farmacia').first().click()

  const apuntar = page.getByLabel('Apuntar algo en Farmacia')
  await apuntar.fill('Ibuprofeno')
  await apuntar.press('Enter')
  await page.waitForTimeout(300)

  await expect(page.getByRole('button', { name: 'Ibuprofeno', exact: true })).toBeVisible()
  await expect(apuntar).toHaveValue('')
  await expect(apuntar).toBeFocused()
})

// Un ítem se apunta donde estás y luego resulta que iba en otra cesta. Mover
// salió de la fila el 09-09-2026 —eran cuatro botones de 28 px pegados en el
// borde donde pasa el pulgar— y vive en el sheet, que se abre tocando el nombre.
test('un ítem se puede mover de una lista a otra', async ({ page }) => {
  await page.goto('/lists')
  await page.waitForTimeout(700)

  await page.getByText('Farmacia').first().click()
  await page.getByLabel('Apuntar algo en Farmacia').fill('Jabón neutro')
  await page.getByLabel('Apuntar algo en Farmacia').press('Enter')
  await page.waitForTimeout(300)

  await page.getByRole('button', { name: 'Jabón neutro', exact: true }).click()
  await page.getByRole('button', { name: 'Mover a otra lista' }).click()
  const sheet = page.getByRole('dialog', { name: 'Mover «Jabón neutro»' })

  // Mover algo a donde ya está no es una opción: Farmacia no se ofrece.
  await expect(sheet.getByRole('button', { name: 'Farmacia' })).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Limpieza' }).click()
  await page.waitForTimeout(300)

  // Ya no está en Farmacia...
  await expect(page.getByRole('button', { name: 'Jabón neutro', exact: true })).toHaveCount(0)

  // ...sino en Limpieza.
  await page.getByRole('button', { name: 'Volver a las listas' }).click()
  await page.getByText('Limpieza').first().click()
  await expect(page.getByRole('button', { name: 'Jabón neutro', exact: true })).toBeVisible()
})

// Borrar una lista se lleva sus ítems, y desde el sheet de la lista no se ve
// ninguno: es lo que el doble toque no puede contar, así que aquí pregunta. Se
// comprueba lo que hace distinto a un diálogo: que diga cuántos ítems se van, y
// que cancelar devuelva el formulario en vez de dejar la papelera armada.
test('borrar una lista pregunta cuánto se lleva por delante', async ({ page }) => {
  await page.goto('/lists')
  await page.waitForTimeout(700)

  await page.getByText('Bricolaje').first().click()
  await page.getByRole('button', { name: 'Editar la lista Bricolaje' }).click()

  const edicion = page.getByRole('dialog', { name: 'Editar lista' })
  await edicion.getByRole('button', { name: 'Eliminar lista' }).click()

  // El sheet pasa a ser la pregunta, con la cuenta de lo que se va. El número
  // no se fija: lo que se prueba es que lo diga, no cuántos trae la demo.
  const pregunta = page.getByRole('dialog', { name: 'Eliminar lista' })
  await expect(pregunta.getByText(/Con ella se van sus \d+ ítems/)).toBeVisible()

  await pregunta.getByRole('button', { name: 'Cancelar' }).click()
  await expect(edicion.getByLabel('Nombre')).toHaveValue('Bricolaje')

  await edicion.getByRole('button', { name: 'Eliminar lista' }).click()
  await pregunta.getByRole('button', { name: 'Sí, eliminar la lista' }).click()
  await page.waitForTimeout(300)

  // Se cierra el sheet, se vuelve al índice y la lista ya no está.
  await expect(page.getByText('Bricolaje')).toHaveCount(0)
})

// Las listas van al revés que una lista de tareas: marcar no archiva, devuelve
// el ítem al catálogo de lo que se compra siempre, y desde ahí se vuelve a
// apuntar que hace falta sin reescribirlo.
test('lo marcado vuelve al catálogo y se puede volver a pedir', async ({ page }) => {
  await page.goto('/lists')
  await page.waitForTimeout(700)
  await page.getByText('Farmacia').first().click()

  // "Gasas estériles" viene ya marcado en la demo: está en el catálogo, y el
  // catálogo entra abierto, así que se ve sin tocar nada. Lo que se ofrece es
  // plegarlo.
  await expect(page.getByRole('button', { name: /Ocultar lo de siempre/ })).toBeVisible()

  await page.getByRole('button', { name: /Apuntar que hace falta Gasas estériles/ }).click()
  await page.waitForTimeout(300)

  // Ahora hace falta, y el círculo ofrece lo contrario.
  await expect(page.getByRole('button', { name: /Ya tenéis Gasas estériles/ })).toBeVisible()
})

// Lo que hay que hacer un día es parte de lo que pasa ese día. La tarea se crea
// en Tareas pero se ve —y se marca— en el calendario, sin volver: el calendario
// abre en la agenda del día de hoy, y ahí las tareas van con los planes.
// Los datos de demo son de junio, así que la tarea se crea aquí para que caiga
// en el día que se está pintando.
test('el calendario enseña las tareas que vencen hoy', async ({ page }) => {
  const hoy = new Date()
  const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`

  await page.goto('/tasks')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Nueva tarea' }).click()
  await page.locator('#task-title').fill('Recoger el paquete')
  await page.locator('#task-due').fill(iso)
  await page.getByRole('button', { name: 'Crear tarea' }).click()
  await page.waitForTimeout(300)
  await expect(page.getByText('Recoger el paquete')).toBeVisible()

  await page.goto('/calendar')
  await page.waitForTimeout(800)
  await verEnMes(page)

  await abrirTareasDelDia(page)
  await expect(page.getByText('Recoger el paquete')).toBeVisible()

  // Y se marca sin salir del calendario: al hacerlo deja de estar pendiente.
  await page.getByRole('button', { name: /Marcar .*Recoger el paquete.* como completada/ }).click()
  await page.waitForTimeout(400)
  await expect(page.getByText('Recoger el paquete')).toHaveCount(0)
})

// Marcar una tarea que se repite no la completa: le empuja la fecha a la
// siguiente vez. Por eso no había forma de deshacerlo —no quedaba nada
// desmarcado que volver a tocar— y hacía falta el aviso con el botón.
test('una tarea que se repite, marcada sin querer, se puede deshacer', async ({ page }) => {
  const hoy = new Date()
  const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`

  await page.goto('/tasks')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Nueva tarea' }).click()
  await page.locator('#task-title').fill('Regar las plantas')
  await page.locator('#task-due').fill(iso)
  await page.locator('#task-recurrence').selectOption('daily')
  await page.getByRole('button', { name: 'Crear tarea' }).click()
  await page.waitForTimeout(300)

  await page.goto('/calendar')
  await page.waitForTimeout(800)
  // En móvil la agenda ya no va debajo del mes (28-09-2026): vive en su vista.
  await elegirVista(page, 'Agenda')

  // Marcarla no la completa: le empuja la fecha a mañana. Se comprueba por
  // bloques y no en toda la página, porque desde el rediseño la agenda enseña
  // también los próximos días: la tarea no desaparece, se muda de sitio, y eso
  // es justo lo que hay que ver.
  await abrirTareasDelDia(seccionDeHoy(page))
  await expect(seccionDeHoy(page).getByText('Regar las plantas')).toBeVisible()

  await page.getByRole('button', { name: /Marcar .*Regar las plantas.* como completada/ }).click()
  await page.waitForTimeout(400)
  await expect(seccionDeHoy(page).getByText('Regar las plantas')).toHaveCount(0)
  await expect(seccionDeManana(page).getByText('Regar las plantas')).toBeVisible()

  // El aviso dice las dos cosas: que se ha hecho y cómo volver atrás.
  // Y no dice «Hecho» a secas: dice que la tarea sigue, y cuándo toca (27-12-2026).
  await expect(page.getByRole('status')).toContainText('Hecha hoy · Próxima vez, mañana')
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await page.waitForTimeout(600)

  // Vuelve a vencer hoy, y el aviso se retira.
  await abrirTareasDelDia(seccionDeHoy(page))
  await expect(seccionDeHoy(page).getByText('Regar las plantas')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0)
})

// La pregunta de una tarea compartida es "¿quién la hace?". Hasta la migración
// 015 era la única cosa de la app que no sabía contestarla.
test('una tarea se puede asignar a alguien y se ve de quién es', async ({ page }) => {
  await page.goto('/tasks')
  await page.waitForTimeout(700)

  await page.getByRole('button', { name: 'Nueva tarea' }).click()
  const sheet = page.getByRole('dialog', { name: 'Nueva tarea' })
  await page.locator('#task-title').fill('Regar las plantas')
  await sheet.getByRole('button', { name: 'María' }).click()
  await page.getByRole('button', { name: 'Crear tarea' }).click()
  await page.waitForTimeout(400)

  // La tarea aparece con el nombre de quien la lleva.
  const fila = page.locator('div').filter({ hasText: /^Regar las plantas/ }).first()
  await expect(fila).toContainText('María')
})

// Con el tiempo la lista se hace larga y "¿apunté lo de la vitamina?" solo se
// contesta a base de scroll.
test('las tareas se buscan por texto', async ({ page }) => {
  await page.goto('/tasks')
  await page.waitForTimeout(700)

  await expect(page.getByText('Llamar al seguro del coche')).toBeVisible()
  await page.getByLabel('Buscar tareas').fill('vitamina')

  await expect(page.getByText('Dar la vitamina a Cris')).toBeVisible()
  await expect(page.getByText('Llamar al seguro del coche')).toHaveCount(0)
})

// Buscar tiene que enseñar también lo ya hecho. "Completadas" arranca plegada
// —lo hecho no es lo que se viene a mirar—, pero si lo único que coincide está
// ahí dentro, dejarlo debajo del pliegue contesta "sin coincidencias" a una
// búsqueda que sí encontró algo. En la demo, "Cambiar las bombillas del pasillo"
// está marcada.
test('buscar enseña también las tareas ya hechas', async ({ page }) => {
  await page.goto('/tasks')
  await page.waitForTimeout(700)

  // De partida no se ve: está detrás del pliegue de "Completadas".
  await expect(page.getByText('Cambiar las bombillas del pasillo')).toHaveCount(0)

  await page.getByLabel('Buscar tareas').fill('bombillas')
  await expect(page.getByText('Cambiar las bombillas del pasillo')).toBeVisible()
})

// Borrar una tarea es un toque, sin paso de confirmación: la red es el «Deshacer» que
// sale después (ver «una tarea eliminada se puede recuperar»). Un «Confirmar» delante
// era protección doble y obligaba a tocar dos veces para algo que se puede devolver.
test('borrar una tarea es un toque y avisa con «Deshacer»', async ({ page }) => {
  await page.goto('/tasks')
  await page.waitForTimeout(700)

  await page.getByRole('button', { name: 'Eliminar la tarea Sacar la basura' }).click()
  await expect(page.getByText('Sacar la basura')).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Tarea eliminada')
  await expect(page.getByRole('button', { name: 'Deshacer' })).toBeVisible()
})

// Las notas: el ciclo entero en la pantalla más simple de la app. Se prueba aquí
// y no solo en unitarios porque lo que puede romperse es la vuelta al store —una
// nota nueva tiene que aparecer sin recargar— y el orden, que es lo único que
// esta pantalla decide.
test('una nota nueva aparece en el índice, se edita y se borra', async ({ page }) => {
  await page.goto('/notes')
  await page.waitForTimeout(700)

  await page.getByRole('button', { name: 'Nueva nota' }).click()
  const alta = page.getByRole('dialog', { name: 'Nueva nota' })
  await alta.getByLabel('Título').fill('Alarma de casa')
  await alta.getByLabel(/Contenido/).fill('Código: 4321' + String.fromCharCode(10) + 'Se apaga desde el panel de la entrada')
  await alta.getByRole('button', { name: 'Crear nota' }).click()

  await expect(page.getByText('Alarma de casa')).toBeVisible()
  // El cuerpo se lee desde la tarjeta, sin abrir nada: es la diferencia con un
  // documento, que hay que abrir para verlo. Se busca dentro de la tarjeta
  // porque el sheet cerrado sigue en el árbol con su textarea escrito.
  await expect(page.getByRole('article', { name: 'Alarma de casa' })).toContainText('Código: 4321')

  // Editar es un botón con su nombre (27-12-2026): la tarjeta ya no es un botón entero.
  await page.getByRole('button', { name: 'Editar la nota «Alarma de casa»' }).click()
  const edicion = page.getByRole('dialog', { name: 'Editar nota' })
  await edicion.getByLabel('Título').fill('Alarma de casa y garaje')
  await edicion.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText('Alarma de casa y garaje')).toBeVisible()

  await page.getByRole('button', { name: 'Editar la nota «Alarma de casa y garaje»' }).click()
  const borrado = page.getByRole('dialog', { name: 'Editar nota' })
  await borrado.getByRole('button', { name: 'Eliminar nota' }).click()
  await expect(page.getByText('Alarma de casa y garaje')).toHaveCount(0)
})

// Deshacer no era solo marcar una tarea. Lo que se toca sin querer al pasar el
// pulgar es marcar un ítem de la compra, y eliminar una tarea, una nota o un ítem
// —aunque pidan confirmación— también se lamenta un segundo después. Cada uno
// deja su «Deshacer» durante unos segundos y lo devuelve a como estaba.
test('un ítem marcado sin querer se puede deshacer', async ({ page }) => {
  await page.goto('/lists')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Nueva lista' }).click()
  await page.locator('#list-name').fill('Compra de prueba')
  await page.getByRole('button', { name: 'Crear lista' }).click()
  await page.waitForTimeout(300)
  await page.getByText('Compra de prueba').first().click()
  const apuntar = page.getByLabel('Apuntar algo en Compra de prueba')
  await apuntar.fill('Pan de molde')
  await apuntar.press('Enter')

  const falta = page.getByRole('button', { name: 'Ya tenéis Pan de molde, quitar de lo que falta' })
  await falta.click()
  // Marcado: ya no falta, y el aviso dice cómo volver atrás.
  await expect(falta).toHaveCount(0)
  // El aviso dice cuál (27-12-2026): con «Hecho» a secas no se sabía qué fila se había tocado.
  await expect(page.getByRole('status')).toContainText('«Pan de molde» ya no falta')
  await page.getByRole('button', { name: 'Deshacer' }).click()

  // Vuelve a faltar, y el aviso se retira.
  await expect(falta).toBeVisible()
  await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0)
})

test('un ítem eliminado se puede recuperar con su cantidad', async ({ page }) => {
  await page.goto('/lists')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Nueva lista' }).click()
  await page.locator('#list-name').fill('Compra de prueba')
  await page.getByRole('button', { name: 'Crear lista' }).click()
  await page.waitForTimeout(300)
  await page.getByText('Compra de prueba').first().click()
  const apuntar = page.getByLabel('Apuntar algo en Compra de prueba')
  await apuntar.fill('Yogures')
  await apuntar.press('Enter')
  await page.getByRole('button', { name: 'Añadir una unidad de Yogures' }).click()
  await expect(page.getByText('2', { exact: true }).first()).toBeVisible()

  await page.getByText('Yogures').first().click()
  await page.getByRole('button', { name: 'Eliminar ítem' }).click()
  await expect(page.getByText('Yogures')).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Eliminado')

  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.getByText('Yogures').first()).toBeVisible()
  await expect(page.getByText('2', { exact: true }).first()).toBeVisible()
})

test('una tarea eliminada se puede recuperar', async ({ page }) => {
  await page.goto('/tasks')
  await page.waitForTimeout(700)

  await page.getByRole('button', { name: 'Eliminar la tarea Sacar la basura' }).click()
  await expect(page.getByText('Sacar la basura')).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Tarea eliminada')

  await page.getByRole('button', { name: 'Deshacer' }).click()
  // Vuelve con lo que tenía: no solo el título, también que se repite cada semana.
  await expect(page.getByText('Sacar la basura')).toBeVisible()
  await page.getByText('Sacar la basura').click()
  const edicion = page.getByRole('dialog', { name: 'Editar tarea' })
  await expect(edicion.locator('#task-recurrence')).toHaveValue('weekly')
})

test('un evento eliminado se puede recuperar', async ({ page }) => {
  await page.goto('/calendar')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  await page.locator('#event-title').fill('Revisión del coche')
  await page.getByRole('button', { name: 'Apuntar', exact: true }).click()
  await page.getByRole('button', { name: /Revisión del coche/ }).first().click()

  const edicion = page.getByRole('dialog', { name: 'Editar lo apuntado' })
  await edicion.getByRole('button', { name: 'Eliminar' }).click()
  await expect(page.getByRole('button', { name: /Revisión del coche/ })).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Evento eliminado')

  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.getByRole('button', { name: /Revisión del coche/ }).first()).toBeVisible()
})

test('una comida eliminada se puede recuperar', async ({ page }) => {
  await page.goto('/meals')
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: 'Añadir comida' }).first().click()
  const alta = page.getByRole('dialog', { name: 'Añadir comida' })
  await page.locator('#meal-name').fill('Croquetas de prueba')
  await alta.getByRole('button', { name: 'Guardar comida' }).click()
  await expect(page.getByText('Croquetas de prueba').first()).toBeVisible()

  await page.getByRole('button', { name: 'Editar Croquetas de prueba' }).click()
  await page.getByRole('dialog', { name: 'Editar comida' }).getByRole('button', { name: 'Eliminar comida' }).click()
  await expect(page.getByText('Croquetas de prueba')).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Comida eliminada')

  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.getByText('Croquetas de prueba').first()).toBeVisible()
})

test('una nota eliminada se puede recuperar con su contenido', async ({ page }) => {
  await page.goto('/notes')
  await page.waitForTimeout(700)

  await page.getByRole('button', { name: 'Editar la nota «Contador de la luz»' }).click()
  const edicion = page.getByRole('dialog', { name: 'Editar nota' })
  const contenido = await edicion.getByLabel(/Contenido/).inputValue()
  expect(contenido.length).toBeGreaterThan(0)
  await edicion.getByRole('button', { name: 'Eliminar nota' }).click()
  await expect(page.getByText('Contador de la luz')).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Nota eliminada')

  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.getByRole('article', { name: 'Contador de la luz' })).toContainText(contenido.split(String.fromCharCode(10))[0])
})

// Lo que justifica que exista `pinned`: la clave del wifi se consulta todo el año
// y no se toca nunca, así que sin fijar quedaría la última. En los datos demo va
// fijada y "Contador de la luz" no.
test('las notas fijadas salen las primeras', async ({ page }) => {
  await page.goto('/notes')
  await page.waitForTimeout(700)

  const titulos = await page.locator('main article p.font-bold').allInnerTexts()
  // Las dos fijadas ocupan los dos primeros sitios. Entre ellas manda la fecha
  // —'Teléfonos útiles' se tocó después—, así que no se fija cuál va primera:
  // lo que prueba el test es que ninguna sin fijar se les cuela delante.
  expect(titulos.slice(0, 2).sort()).toEqual(['Teléfonos útiles', 'Wifi de casa'])
  expect(titulos.indexOf('Contador de la luz')).toBeGreaterThan(1)
})

// Un papel caducado no avisa por su cuenta: el DNI vale hasta que un día no
// vale. En la demo, el DNI de Carlos caduca el 20 de agosto de 2026.
test('un documento con caducidad lo dice en su tarjeta', async ({ page }) => {
  await page.goto('/docs')
  await page.waitForTimeout(700)

  await expect(page.getByText(/Caduc[óa] el 20 ago\.? 2026/)).toBeVisible()
})

// Los filtros de Documentos son solo las categorías que tienen algún papel
// dentro. En la demo hay documentos de Salud, Personal, Vivienda, Vehículo,
// Seguros, Finanzas, Facturas y Viajes, pero ninguno de Colegio ni de Mascotas:
// esas dos pastillas no pueden estar, porque llevarían a una pantalla vacía.
test('en Documentos solo se filtran las categorías que tienen documentos', async ({ page }) => {
  await page.goto('/docs')
  await page.waitForTimeout(700)

  // Acotado a la tira: «Salud» también sale en la tarjeta de cada documento de
  // esa categoría, y el formulario del sheet vive en el DOM aunque esté cerrado.
  const filtros = page.getByRole('group', { name: 'Filtrar por categoría' })
  await expect(filtros.getByRole('button', { name: 'Todos' })).toBeVisible()
  await expect(filtros.getByRole('button', { name: 'Salud' })).toBeVisible()
  await expect(filtros.getByRole('button', { name: 'Colegio' })).toHaveCount(0)
  await expect(filtros.getByRole('button', { name: 'Mascotas' })).toHaveCount(0)

  // Y el catálogo completo sigue estando donde hace falta: al guardar un papel.
  await page.getByRole('button', { name: 'Añadir documento' }).click()
  const dialog = page.getByRole('dialog', { name: 'Añadir documento' })
  await expect(dialog.getByRole('button', { name: 'Colegio' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Mascotas' })).toBeVisible()
})

// La copia de seguridad de la familia. Se descarga de verdad y se lee: es lo único
// que prueba el camino completo —store, JSON, blob y descarga—, y sobre todo lo
// único que puede confirmar que dentro no hay tokens. El resto de la lógica está en
// `e2e/unit/export.spec.ts`, que no necesita navegador.
test('la copia de seguridad se descarga y lleva los datos de la familia', async ({ page }) => {
  await page.goto('/settings')
  await page.waitForTimeout(800)
  // La copia de seguridad vive en la sección "Cuenta". En móvil Ajustes abre en
  // el índice de secciones, así que se entra por su fila.
  await page.getByRole('link', { name: 'Cuenta' }).click()
  await page.waitForTimeout(500)

  // Sin cifrar hay que pedirlo: el sheet abre en «cifrada» y el botón lo dice.
  await page.getByRole('button', { name: 'Preparar una copia' }).click()
  const hoja = page.getByRole('dialog', { name: 'Copia de seguridad' })
  await expect(hoja.getByRole('button', { name: 'Descargar la copia cifrada' })).toBeVisible()
  await hoja.getByLabel('Sin cifrar').check()
  await expect(hoja.getByText(/cualquiera que llegue a él/)).toBeVisible()

  const descarga = page.waitForEvent('download')
  await hoja.getByRole('button', { name: 'Descargar sin cifrar' }).click()
  const archivo = await descarga

  // El nombre lleva la familia y la fecha local.
  expect(archivo.suggestedFilename()).toMatch(/^farpi-.+-\d{4}-\d{2}-\d{2}\.json$/)

  const ruta = await archivo.path()
  const contenido = JSON.parse(readFileSync(ruta, 'utf8'))

  expect(contenido.farpi_export).toBe(2)
  expect(contenido.familia.nombre).toBeTruthy()
  // Los datos demo tienen documentos, eventos y personas: si alguno viene vacío,
  // es que el store no llegó a la exportación.
  expect(contenido.datos.documents.length).toBeGreaterThan(0)
  expect(contenido.datos.events.length).toBeGreaterThan(0)
  expect(contenido.datos.family_members.length).toBeGreaterThan(0)

  // Lo que no puede estar, mirado sobre el archivo real y no sobre el objeto.
  const bruto = readFileSync(ruta, 'utf8')
  for (const prohibido of ['refresh_token', 'access_token', 'storage_connections', 'p256dh']) {
    expect(bruto).not.toContain(prohibido)
  }
})

// La copia cifrada, de punta a punta: se eligen categorías, se cifra en el
// navegador y el archivo descargado se abre aquí con la misma función que usa el
// script de recuperación. Con la clave buena sale la copia; con otra, no.
test('la copia cifrada se abre con su clave y solo lleva lo elegido', async ({ page }) => {
  await page.goto('/settings')
  await page.getByRole('link', { name: 'Cuenta' }).click()
  await page.getByRole('button', { name: 'Preparar una copia' }).click()
  const hoja = page.getByRole('dialog', { name: 'Copia de seguridad' })

  // Sin notas ni finanzas: el resumen de antes de descargar ya no las cuenta.
  await hoja.getByLabel('Notas').uncheck()
  await hoja.getByLabel('Finanzas').uncheck()
  await expect(hoja.locator('[data-resumen-copia]')).not.toContainText(/notas?|apuntes?/)
  await expect(hoja.getByText(/no los archivos/)).toBeVisible()

  // Una clave corta o que no coincide no descarga nada y dice por qué.
  await hoja.getByLabel('Clave de la copia').fill('corta')
  await hoja.getByLabel('Repite la clave').fill('corta')
  await hoja.getByRole('button', { name: 'Descargar la copia cifrada' }).click()
  await expect(hoja.getByText(/al menos 10 caracteres/)).toBeVisible()

  const clave = 'una frase de prueba larga'
  await hoja.getByLabel('Clave de la copia').fill(clave)
  await hoja.getByLabel('Repite la clave').fill(clave)
  const descarga = page.waitForEvent('download')
  await hoja.getByRole('button', { name: 'Descargar la copia cifrada' }).click()
  const archivo = await descarga
  expect(archivo.suggestedFilename()).toMatch(/^farpi-.+-\d{4}-\d{2}-\d{2}\.cifrada\.json$/)
  // Al terminar, la clave no se queda escrita en el formulario.
  await expect(hoja.getByLabel('Clave de la copia')).toHaveValue('')

  const bruto = readFileSync(await archivo.path(), 'utf8')
  expect(bruto).not.toContain('Familia de Carlos')
  const copia = JSON.parse(await descifrarCopia(bruto, clave))
  expect(copia.categorias).toEqual(['calendario', 'tareas', 'listas', 'comidas', 'documentos'])
  expect(copia.datos.events.length).toBeGreaterThan(0)
  expect(copia.datos.notes).toEqual([])
  expect(copia.datos.expenses).toEqual([])
  await expect(descifrarCopia(bruto, 'otra frase cualquiera')).rejects.toBeInstanceOf(ErrorDeCopia)
})

// Los archivos viven en el Google Drive de quien los sube, pero en modo demo no
// hay proveedor al que conectarse: los papeles no salen de este navegador. El
// sheet tiene que decirlo y **no** ofrecer un botón que no lleva a ningún sitio,
// que es lo que pasaría si `connectUrl` no fuese `null` en el mock.
test('en modo demo el sheet de documentos no ofrece conectar Drive', async ({ page }) => {
  await page.goto('/docs')
  await page.waitForTimeout(700)

  await page.getByRole('button', { name: 'Añadir documento' }).click()
  const dialog = page.getByRole('dialog', { name: 'Añadir documento' })
  await expect(dialog).toBeVisible()

  // El selector de archivo de siempre sigue estando: en demo se sube igual, al
  // almacenamiento del navegador.
  await expect(dialog.getByText('Seleccionar archivo…')).toBeVisible()
  await expect(dialog.getByRole('link', { name: /Conectar Google Drive/ })).toHaveCount(0)
})

// Un botón de guardar no se apaga porque falte un campo: se deja pulsable y que
// hable el validador. El de documentos era el único que se apagaba —sin archivo,
// con un archivo que no valía o sin Drive conectado—, así que el
// «Selecciona un archivo.» que hay escrito no se podía ver nunca: el botón que
// tenía que enseñarlo estaba muerto. El nombre va primero porque su `required`
// corta antes, que es justo el orden en que se leen los dos avisos.
test('el sheet de documentos dice qué falta en vez de apagar el botón', async ({ page }) => {
  await page.goto('/docs')
  await page.waitForTimeout(700)

  await page.getByRole('button', { name: 'Añadir documento' }).click()
  const dialog = page.getByRole('dialog', { name: 'Añadir documento' })
  await expect(dialog).toBeVisible()

  const guardar = page.getByRole('button', { name: 'Guardar documento' })
  await expect(guardar).toBeEnabled()

  await dialog.getByLabel('Nombre', { exact: true }).fill('Contrato del gas')
  await guardar.click()

  await expect(dialog.getByText('Selecciona un archivo.')).toBeVisible()
  // Y sigue abierto con lo escrito donde estaba: el aviso no sirve de nada si se
  // lleva por delante el formulario.
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Nombre', { exact: true })).toHaveValue('Contrato del gas')
})

// Al crear, la vista reutiliza siempre la misma `key`, así que el sheet no se
// remonta entre altas: el archivo elegido y su error son estado local del
// componente y sobrevivían a cerrarlo sin guardar. El siguiente documento
// arrancaba con medio formulario en blanco —el nombre— y medio puesto —el
// archivo del anterior—, listo para subir un papel que nadie había vuelto a
// elegir.
test('el archivo elegido no se queda puesto para el siguiente documento', async ({ page }) => {
  await page.goto('/docs')
  await page.waitForTimeout(700)

  await page.getByRole('button', { name: 'Añadir documento' }).click()
  const dialog = page.getByRole('dialog', { name: 'Añadir documento' })
  await expect(dialog).toBeVisible()

  await dialog.locator('input[type="file"]').setInputFiles({
    name: 'recibo-del-agua.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 farpi'),
  })
  await expect(dialog.getByText('recibo-del-agua.pdf')).toBeVisible()
  // El nombre del documento se rellena solo con el del archivo, sin la extensión.
  await expect(dialog.getByLabel('Nombre', { exact: true })).toHaveValue('recibo-del-agua')

  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  await page.waitForTimeout(500)

  await page.getByRole('button', { name: 'Añadir documento' }).click()
  await expect(dialog.getByText('Seleccionar archivo…')).toBeVisible()
  await expect(dialog.getByLabel('Nombre', { exact: true })).toHaveValue('')
})

// Conectar Drive es salir de Farpi: el navegador se va a Google y vuelve con la
// app recargada, así que lo escrito en el sheet se perdía. La ida no se puede
// tocar aquí —en modo demo el cartel de conectar no se pinta— pero la vuelta sí,
// que es la mitad que se veía vacía: se deja lo que deja `guardaBorrador` y se
// abre el alta.
test('lo escrito antes de ir a conectar Drive sigue ahí al volver', async ({ page }) => {
  await page.goto('/docs')
  await page.waitForTimeout(700)

  await page.evaluate(() => {
    sessionStorage.setItem('farpi_borrador_documento', JSON.stringify({
      name: 'Contrato del gas', description: 'Tarifa nueva', category: 'vivienda',
      child_id: null, member_id: null, mime_type: 'application/pdf',
      size_bytes: 0, expires_on: '2027-03-01',
    }))
  })

  await page.getByRole('button', { name: 'Añadir documento' }).click()
  const dialog = page.getByRole('dialog', { name: 'Añadir documento' })
  await expect(dialog.getByLabel('Nombre', { exact: true })).toHaveValue('Contrato del gas')
  await expect(dialog.getByRole('button', { name: 'Vivienda' })).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.getByLabel('Caduca el')).toHaveValue('2027-03-01')

  // Y se gasta al recuperarlo: un borrador de hace media hora no puede aparecer
  // dentro de un alta que no tiene nada que ver.
  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Añadir documento' }).click()
  await expect(dialog.getByLabel('Nombre', { exact: true })).toHaveValue('')
})

// Dos cosas de la tira de filtros que se arreglaron juntas porque son la misma:
// la tira no contaba lo que hacía. Cuál estaba puesta se decía solo con el color
// —quien usa un lector de pantalla oía ocho botones iguales— y «+4 más» abría
// sin cerrar: quien lo tocaba para ver si había carpeta de Viajes se quedaba con
// dos filas de filtros por encima de los papeles el resto de la sesión.
test('la tira de categorías dice cuál está puesta y se vuelve a plegar', async ({ page }) => {
  await page.goto('/docs')
  await page.waitForTimeout(700)

  const filtros = page.getByRole('group', { name: 'Filtrar por categoría' })
  await expect(filtros.getByRole('button', { name: 'Todos', pressed: true })).toBeVisible()

  await filtros.getByRole('button', { name: 'Salud' }).click()
  await expect(filtros.getByRole('button', { name: 'Salud', pressed: true })).toBeVisible()
  await expect(filtros.getByRole('button', { name: 'Todos', pressed: false })).toBeVisible()

  // En la demo hay papeles de ocho categorías y se enseñan cuatro, así que
  // «Seguros» —la quinta del catálogo con algo dentro— está detrás del botón.
  await expect(filtros.getByRole('button', { name: 'Seguros' })).toHaveCount(0)
  await filtros.getByRole('button', { name: '+4 más' }).click()
  await expect(filtros.getByRole('button', { name: 'Seguros' })).toBeVisible()

  await filtros.getByRole('button', { name: 'Ver menos' }).click()
  await expect(filtros.getByRole('button', { name: 'Seguros' })).toHaveCount(0)
  await expect(filtros.getByRole('button', { name: '+4 más' })).toBeVisible()
})

// Buscar en el calendario mira todo el histórico y no el tramo que se pinta:
// "¿cuándo fue la revisión?" es una pregunta sobre el pasado.
test('el calendario busca también en el pasado', async ({ page }) => {
  await page.goto('/calendar')
  await page.waitForTimeout(800)
  // El buscador vive en la agenda, que en móvil es su propia vista.
  await elegirVista(page, 'Agenda')

  await page.getByLabel('Buscar en el calendario').fill('itv')

  // La cabecera dice cuántos hay y dónde ha mirado. Antes ponía "Búsqueda" en
  // una línea aparte, encima del recuento; ahora es una sola línea, que dice lo
  // mismo con más información y deja sitio a los resultados.
  await expect(page.getByText(/1 resultado en todo el calendario/)).toBeVisible()
  await expect(page.getByText('ITV del coche')).toBeVisible()
})

// La lista que va debajo del mes arrancaba **siempre en hoy**, se mirase el mes
// que se mirase: con la rejilla en agosto, debajo seguía encabezando "Hoy" con
// lo de junio. Dos meses en la misma pantalla y nada que lo avisara. Se prueba
// con el rótulo "Hoy" porque es el único que dice a qué día está anclada la
// lista sin depender de en qué día de la semana corra el test.
//
// En escritorio: desde el 28-09-2026, en móvil la lista no va debajo del mes.
test.describe('en escritorio', () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false })
test('la lista de debajo del mes habla del mes que se está mirando', async ({ page }) => {
  const hoy = new Date()
  const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`

  // Algo hoy, para que el tramo "Hoy" exista: un día sin nada no se pinta, y
  // los datos de demo son de junio.
  await page.goto('/calendar')
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  await page.locator('#event-title').fill('Cita de hoy')
  await page.locator('#event-date').fill(iso)
  await page.locator('#event-start').fill('12:00')
  await page.getByRole('button', { name: 'Apuntar', exact: true }).click()
  await page.waitForTimeout(700)

  // En escritorio el mes es la vista de partida y no hay selector desplegable.
  await expect(seccionDeHoy(page)).toBeVisible()

  // Dos meses adelante: la lista se va con la rejilla.
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await page.waitForTimeout(500)
  await expect(seccionDeHoy(page)).toHaveCount(0)

  // Y volver a hoy la trae de vuelta, que es la otra mitad: el ancla se mueve
  // con el mes, no se pierde.
  await page.getByRole('button', { name: 'Hoy', exact: true }).click()
  await page.waitForTimeout(500)
  await expect(seccionDeHoy(page)).toBeVisible()
})
})

// Las cabeceras se configuran en next.config.ts y no se ven al usar la app: si
// alguien las quita sin querer, nadie se entera hasta que pasa algo.
test('las respuestas llevan las cabeceras de seguridad', async ({ page }) => {
  const respuesta = await page.goto('/home')
  const cabeceras = respuesta!.headers()

  expect(cabeceras['x-frame-options']).toBe('DENY')
  expect(cabeceras['x-content-type-options']).toBe('nosniff')
  expect(cabeceras['referrer-policy']).toBe('strict-origin-when-cross-origin')
  expect(cabeceras['permissions-policy']).toContain('camera=()')
  expect(cabeceras['permissions-policy']).toContain('payment=()')
  expect(cabeceras['cross-origin-opener-policy']).toBe('same-origin')
})

// Una abuela que recoge a los niños los martes no tiene cuenta ni correo, y
// aun así hay que poder asignarle cosas. Se da de alta en Ajustes, en su propio
// bloque, y desde ese momento sale en "asignar a" con los adultos. El test
// recorre las dos mitades porque el valor está en la segunda: darla de alta sin
// que aparezca donde se asigna no sirve de nada.
test('un adulto sin cuenta se da de alta en Ajustes y se puede asignar', async ({ page }) => {
  await page.goto('/settings')
  await page.waitForTimeout(800)
  // Las personas viven en "Familia", la primera fila del índice de Ajustes.
  await page.getByRole('link', { name: 'Familia' }).click()
  await page.waitForTimeout(500)

  await page.getByRole('button', { name: 'Añadir adulto' }).click()
  const sheet = page.getByRole('dialog', { name: 'Añadir adulto' })
  // Sin correo y sin acceso: el sheet lo dice, para que nadie espere una invitación.
  await expect(sheet.getByText(/No entra en la app/)).toBeVisible()
  await expect(sheet.locator('#child-name')).toBeVisible()

  await sheet.locator('#child-name').fill('Carmen')
  await sheet.getByRole('button', { name: 'Añadir adulto' }).click()
  await page.waitForTimeout(600)

  // Sale en su bloque, no con los hijos.
  await expect(page.getByRole('button', { name: /Carmen/ })).toBeVisible()
  await expect(page.getByText('Aún no hay adultos sin cuenta')).toHaveCount(0)

  // Y ya se le puede asignar un evento, como a cualquier adulto de la familia.
  await page.goto('/calendar')
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  const evento = page.getByRole('dialog', { name: 'Apuntar en el calendario' })
  await expect(evento.getByRole('button', { name: 'Carmen', exact: true })).toBeVisible()
})

// Unas vacaciones sin nombre: el tipo ya dice lo que son, así que el formulario
// no pide título y al guardar se llaman "Vacaciones". Antes el botón se quedaba
// desactivado y no había forma de apuntarlas sin inventarse un texto.
test('unas vacaciones se apuntan sin escribir título', async ({ page }) => {
  await page.goto('/calendar')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  await page.locator('#event-kind').selectOption('vacaciones')

  // El campo lo dice, y enseña con qué nombre se va a guardar.
  await expect(page.locator('#event-title')).toHaveAttribute('placeholder', 'Vacaciones')
  await expect(page.getByText('Título (opcional)')).toBeVisible()

  await page.locator('#event-date').fill('2026-09-07')
  await page.locator('#event-end-date').fill('2026-09-09')
  const apuntar = page.getByRole('button', { name: 'Apuntar 3 días' })
  await expect(apuntar).toBeEnabled()
  await apuntar.click()
  await page.waitForTimeout(600)

  await verEnMes(page)
  await expect(page.locator('[aria-pressed][aria-label*="de vacaciones"]')).toHaveCount(3)
})

// Las franjas de comida están fijas en el código, pero no todas las casas
// meriendan: en Ajustes se apagan las que no se usan y Comidas deja de pedirlas.
// Apagar no borra, y por eso al final se vuelve a encender: lo que hubiera
// apuntado en esa franja sigue ahí.
test('una franja apagada en Ajustes desaparece de Comidas', async ({ page }) => {
  await page.goto('/settings')
  await page.waitForTimeout(800)
  // Las franjas de comida viven en la sección "Casa", no en el índice.
  await page.getByRole('link', { name: 'Casa' }).click()
  await page.waitForTimeout(500)

  const merienda = page.getByRole('switch', { name: 'Merienda' })
  await expect(merienda).toHaveAttribute('aria-checked', 'true')
  await merienda.click()
  await page.waitForTimeout(500)
  await expect(merienda).toHaveAttribute('aria-checked', 'false')

  // La semana, que es donde se ven las franjas una debajo de otra.
  await page.goto('/meals')
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: 'Esta semana' }).click()
  await page.waitForTimeout(300)

  await expect(page.getByText('Desayuno').first()).toBeVisible()
  await expect(page.getByText('Merienda')).toHaveCount(0)

  // Y el formulario tampoco la ofrece: no se puede apuntar lo que no se ve.
  await page.getByRole('button', { name: 'Añadir comida' }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Añadir comida' })
  await expect(sheet.getByRole('button', { name: /Comida/ }).first()).toBeVisible()
  await expect(sheet.getByText('Merienda')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)

  // Vuelta atrás: la franja reaparece con todo lo que tuviera. Ajustes vuelve a
  // abrir en su índice, así que hay que volver a entrar en "Casa".
  await page.goto('/settings')
  await page.waitForTimeout(800)
  await page.getByRole('link', { name: 'Casa' }).click()
  await page.waitForTimeout(500)
  await page.getByRole('switch', { name: 'Merienda' }).click()
  await page.waitForTimeout(500)
  await page.goto('/meals')
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: 'Esta semana' }).click()
  await expect(page.getByText('Merienda').first()).toBeVisible()
})

// El menú del comedor viene en tres líneas —primero, segundo y postre—, así que
// esas dos franjas piden tres campos. Un desayuno, no: ahí los dos campos extra
// serían huecos que llenar todos los días, y por eso el formulario los quita al
// cambiar de franja en vez de dejarlos escondidos con lo que se hubiera escrito.
test('el comedor se apunta por platos y el desayuno no', async ({ page }) => {
  await page.goto('/meals')
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: 'Añadir comida' }).first().click()

  const sheet = page.getByRole('dialog', { name: 'Añadir comida' })
  await sheet.getByRole('button', { name: 'Comedor' }).click()
  await expect(sheet.getByLabel('Primer plato')).toBeVisible()
  await sheet.getByLabel('Segundo plato').fill('Filete de pollo')
  await sheet.getByLabel('Postre').fill('Fruta del tiempo')

  await sheet.getByRole('button', { name: 'Desayuno' }).click()
  await expect(sheet.getByLabel('Segundo plato')).toHaveCount(0)
  await expect(sheet.getByLabel('Plato')).toBeVisible()

  // Y al volver al comedor los campos vuelven vacíos: lo que se escribió mientras
  // no se veían no se guarda a escondidas.
  await sheet.getByRole('button', { name: 'Comedor' }).click()
  await expect(sheet.getByLabel('Segundo plato')).toHaveValue('')
  await expect(sheet.getByLabel('Postre')).toHaveValue('')
})

// Un descanso deja marcados **todos** los días de su rango, no solo el primero.
// Se cuenta por el nombre accesible del día y no por el color, que es la vía que
// funciona con el dedo y con lector de pantalla; el color de la etiqueta, que en
// móvil va sin nombre, se comprueba en `escritorio.spec.ts`, donde sí lo lleva.
test('un descanso marca todos los días de su rango', async ({ page }) => {
  await page.goto('/calendar')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  await page.locator('#event-kind').selectOption('descanso')

  await page.locator('#event-date').fill('2026-08-11')
  await page.locator('#event-end-date').fill('2026-08-12')
  // `exact`: la pastilla del filtro de personas también lleva su nombre. Dentro del sheet: el de
  // las tareas, cerrado, también lo lleva.
  await page.getByRole('dialog', { name: 'Apuntar en el calendario' }).getByRole('button', { name: 'María', exact: true }).click()
  await page.locator('button[type="submit"][form="event-form"]').click()
  await page.waitForTimeout(600)

  await verEnMes(page)
  await expect(page.locator('[aria-pressed][aria-label*="María descansa"]')).toHaveCount(2)

  // Y una vez en el bloque, con nombre y fechas: dos días no son dos filas.
  await abrirBloque(page, 'Vacaciones y descansos')
  await expect(page.getByRole('button', { name: /^Editar [^:]*: María descansa/ })).toHaveCount(1)
})

// Las unidades de un ítem se suben y se bajan **desde la propia fila**, sin abrir
// nada: se tocan en el súper, con una mano. En 1 no se escribe el número ni se
// ofrece el menos, que "×1" es decir lo que ya dice la fila.
//
// Se apunta un ítem nuevo en vez de coger uno de los de demo: lo recién apuntado
// arranca siempre en uno, y así el test no depende de las cantidades del seed.
// Y se espera por estado y no por reloj, que cada toque pasa por el store y
// recarga: con esperas fijas los clics se atropellaban.
test('las unidades de la compra se cambian desde la fila', async ({ page }) => {
  await page.goto('/lists')
  await page.waitForTimeout(800)
  await page.getByText('Farmacia').first().click()
  await page.waitForTimeout(500)

  await page.getByLabel('Apuntar algo en Farmacia').fill('Ibuprofeno')
  await page.getByLabel('Apuntar algo en Farmacia').press('Enter')

  const mas = page.getByRole('button', { name: 'Añadir una unidad de Ibuprofeno' })
  const menos = page.getByRole('button', { name: 'Quitar una unidad de Ibuprofeno' })

  // Recién apuntado hace falta uno: ni número escrito ni botón de quitar.
  await expect(mas).toHaveCount(1)
  await expect(menos).toHaveCount(0)

  await mas.click()
  await expect(menos).toHaveCount(1)

  // Y de vuelta a uno, donde el menos se retira solo.
  await menos.click()
  await expect(menos).toHaveCount(0)
})

// En Inicio se ven las primeras cosas de la cesta principal; cada ítem dice sus
// unidades si pasan de una: "Fruta y verdura ×2". Lo que **no** se pone es el total
// por cesta, que se probó y se quitó el 04-08-2026: el número no decidía nada y
// pegado al nombre de la lista se leía como parte de él, "Casa 2".
test('en Inicio, cada ítem dice sus unidades', async ({ page }) => {
  await page.goto('/home')
  await page.waitForTimeout(1000)

  // Acotado a su sección: fuera de ella hay más sitios donde sale la compra, y
  // buscar el texto suelto engancharía el primero que aparezca.
  const seccion = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Listas de casa' }) })

  const fila = seccion.getByText('Fruta y verdura', { exact: false }).first()
  await expect(fila).toBeVisible()
  await expect(fila).toContainText('×2')

  // Y un ítem de uno no escribe nada: "×1" diría lo que ya dice la fila.
  await expect(seccion.getByText('Café y leche', { exact: false }).first()).not.toContainText('×')
})

// Un plan terminado se puede desplegar y editar desde Inicio.
test('en Inicio, tocar un plan de hoy lo abre para editarlo después de desplegarlo', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T20:00:00'))
  await page.goto('/calendar')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'Apuntar algo' }).first().click()
  await page.locator('#event-title').fill('Ecografía')
  await page.locator('#event-start').fill('08:15')
  await page.getByRole('button', { name: 'Apuntar', exact: true }).click()
  await page.waitForTimeout(600)

  await page.goto('/home')

  await page.getByRole('button', { name: 'Ver el plan terminado', exact: true }).click()
  await page.getByRole('button', { name: /Ecografía/ }).first().click()

  const dialogo = page.getByRole('dialog', { name: 'Editar lo apuntado' })
  await expect(dialogo).toBeVisible()
  await expect(page.locator('#event-title')).toHaveValue('Ecografía')

  // Y lo que se guarda desde aquí se queda guardado.
  await page.locator('#event-title').fill('Ecografía de las 12')
  // Por el formulario y no por el texto: Inicio lleva también el sheet de la ficha
  // de una persona (cerrado), y su botón se llama igual.
  await page.locator('button[type="submit"][form="event-form"]').click()
  await expect(page.getByRole('button', { name: /Ecografía de las 12/ }).first()).toBeVisible()
})

// ─── Finanzas ────────────────────────────────────────────────────────────────
//
// Los flujos que sostienen la pantalla, y todos son de cuenta: que apuntar un
// gasto mueva su partida, que un ingreso no la mueva pero sí la cuenta del mes, y
// que dos presupuestos pedidos para el mismo trabajo salgan juntos con el barato
// marcado. La conversión de "24,90" a céntimos vive en `e2e/unit/finanzas.spec.ts`;
// aquí se comprueba que llega entera hasta la pantalla.

test('un gasto apuntado mueve la partida de la que sale', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  // La demo está sembrada en junio de 2026, así que el mes en curso arranca
  // vacío: la partida de la compra empieza a cero y entera libre.
  await abrirPartidas(page)
  const compra = page.getByRole('button').filter({ hasText: 'Compra' }).first()
  await expect(compra).toContainText('Quedan 400,00 €')

  await page.getByRole('button', { name: 'Nuevo apunte' }).click()
  await page.locator('#expense-amount').fill('24,90')
  await page.locator('#expense-description').fill('Compra semanal')
  await abrirDetallesDeApunte(page)
  await page.getByRole('button', { name: 'Compra', exact: true }).click()
  await page.getByRole('button', { name: 'Apuntar gasto' }).click()
  await page.waitForTimeout(500)

  // El importe se lee igual en la fila y en la partida, y el resto sale de restar.
  //
  // Se mira dentro de «El día a día» y no en la página entera desde el
  // 14-09-2026: el sheet cerrado sigue montado y ahora lleva dentro las
  // sugerencias —«Compra semanal» acaba de convertirse en una, porque con la de
  // la demo ya van dos—, así que un `getByText` a pelo encuentra dos cosas. Lo
  // que este test quiere ver es la fila, y la fila está aquí.
  await expect(
    page.locator('section[aria-label="El día a día"]').getByText('Compra semanal'),
  ).toBeVisible()
  await expect(compra).toContainText('24,90 €')
  await expect(compra).toContainText('Quedan 375,10 €')
})

// «Llevas 24,90 de 400» deja siempre la misma pregunta detrás: ¿en qué? Desde el
// 03-09-2026 se contesta ahí mismo, sin bajar a la lista del mes entero.
test('una partida se abre y enseña en qué se ha ido', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  await page.getByRole('button', { name: 'Nuevo apunte' }).click()
  await page.locator('#expense-amount').fill('24,90')
  await page.locator('#expense-description').fill('Compra semanal')
  await abrirDetallesDeApunte(page)
  await page.getByRole('button', { name: 'Compra', exact: true }).click()
  await page.getByRole('button', { name: 'Apuntar gasto' }).click()
  await page.waitForTimeout(500)

  await abrirPartidas(page)
  const partidas = page.locator('section[aria-label="Partidas del mes"]')
  const compra = partidas.getByRole('button').filter({ hasText: 'Compra' }).first()
  // Cerrada no enseña sus líneas: lo que se ve es la cuenta, no la lista.
  await expect(partidas).not.toContainText('Compra semanal')

  await compra.click()
  await expect(partidas).toContainText('Compra semanal')
  await expect(partidas).toContainText('24,90 €')

  // Y tocar una línea abre ese apunte, no la partida.
  await partidas.getByRole('button', { name: /Compra semanal/ }).click()
  await expect(page.locator('#expense-amount')).toHaveValue('24,90')
})

// «Nueva partida» abría «Fijos» y te dejaba allí, mirando otra pantalla, cuando
// lo que querías era una partida más en la lista que tenías delante (03-09-2026).
test('«Nueva partida» abre el sheet en «Este mes», sin cambiar de pestaña', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  await page.getByRole('button', { name: 'Nueva partida' }).click()
  await expect(page.getByRole('dialog', { name: 'Nueva partida' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Este mes', exact: true })).toHaveAttribute('aria-selected', 'true')

  await page.locator('#budget-name').fill('Vuelta al cole')
  await page.locator('#budget-limit').fill('200')
  await page.getByRole('button', { name: 'Crear partida' }).click()
  await page.waitForTimeout(500)

  // Y se ve en el mes que se estaba mirando, sin ir a ninguna parte.
  await abrirPartidas(page)
  await expect(page.locator('section[aria-label="Partidas del mes"]')).toContainText('Vuelta al cole')
})

// La cuenta del mes es el número que esta pantalla existe para dar, y sale de
// tres sitios a la vez: los fijos sembrados, lo que se gasta y lo que entra.
test('los fijos dan la cuenta del mes, y un ingreso no toca las partidas', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  // Sembrados: 1.650 + 1.480 de nóminas, 780 + 74 + 49,90 + 32 de recibos.
  const resumen = page.getByRole('region', { name: 'Resumen del mes' })
  await expect(resumen).toContainText('3.130,00 €')
  await expect(resumen).toContainText('−935,90 €')
  await expect(resumen).toContainText('2.194,10 €')

  await abrirPartidas(page)
  const compra = page.getByRole('button').filter({ hasText: 'Compra' }).first()
  await expect(compra).toContainText('Quedan 400,00 €')

  // Un ingreso no pregunta por partida —el campo no está— y no mueve ninguna,
  // pero sí sube lo que queda del mes.
  await page.getByRole('button', { name: 'Nuevo apunte' }).click()
  await page.getByRole('button', { name: 'Un ingreso', exact: true }).click()
  await expect(page.getByText('De qué partida sale')).toHaveCount(0)
  await page.locator('#expense-amount').fill('120')
  await page.locator('#expense-description').fill('Clases particulares')
  await page.getByRole('button', { name: 'Apuntar ingreso' }).click()
  await page.waitForTimeout(500)

  await expect(compra).toContainText('Quedan 400,00 €')
  await expect(resumen).toContainText('2.314,10 €')
})

test('un gasto fijo nuevo baja lo que queda para el mes', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)
  await page.getByRole('tab', { name: 'Fijos' }).click()

  const sale = page.getByRole('region', { name: 'Sale al mes' })
  await expect(sale).toContainText('−935,90 €')

  await sale.getByRole('button', { name: 'Nuevo gasto' }).click()
  await page.locator('#fixed-entry-name').fill('Gimnasio')
  await page.locator('#fixed-entry-amount').fill('39,90')
  await page.getByRole('button', { name: 'Añadir gasto fijo' }).click()
  await page.waitForTimeout(500)

  await expect(sale).toContainText('Gimnasio')
  await expect(sale).toContainText('−975,80 €')

  // Y la cuenta de «Este mes» se entera sin tocar nada más.
  await page.getByRole('tab', { name: 'Este mes', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Resumen del mes' })).toContainText('2.154,20 €')
})

// ─── Los meses cerrados ──────────────────────────────────────────────────────
//
// La pieza que le da historia a Finanzas (02-09-2026). Lo que hay que ver es que
// un mes que terminó enseña **lo que valía entonces** y no lo de hoy, porque es
// justo lo que antes no hacía.
//
// La demo trae junio y julio ya cerrados con otras cifras —en junio el alquiler
// eran 760 € y la compra 350—, y agosto lo cierra la propia app al arrancar.

/**
 * El nombre con el que la tira de meses llama a un mes: «Junio 2026». Es el
 * `aria-label` de su chip, y lo que hace que estos tests no dependan de cómo se
 * pinte —tres letras, con año o sin él—.
 *
 * Los doce escritos y no `toLocaleDateString`, que en `es-ES` mete un «de» en
 * medio («junio de 2026») y no es lo que pinta la app, que usa `date-fns`.
 */
const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

/**
 * El «hoy» de todos los tests de Finanzas de aquí abajo. La demo está sembrada en
 * junio de 2026, con junio y julio cerrados, y estos tests cuentan meses hacia
 * atrás desde septiembre («3 atrás» es junio). Con el reloj real fallaban en cuanto
 * cambiaba el mes (7-10-2026): no era la app, era el test leyendo la fecha de hoy.
 */
const HOY_DE_FINANZAS = new Date('2026-09-15T12:00:00')

function nombreDelMes(salto: number): string {
  const hoy = HOY_DE_FINANZAS
  const destino = new Date(hoy.getFullYear(), hoy.getMonth() + salto, 1)
  return `${MESES[destino.getMonth()]} ${destino.getFullYear()}`
}

/**
 * Va del mes en curso a otro, abriendo el desplegable del selector y eligiéndolo.
 *
 * El desplegable y el rótulo dicen los dos «Junio 2026», así que hay que acotar a
 * la lista (`role="menu"`) para no chocar con el botón que la abre.
 */
async function irAMes(page: import('@playwright/test').Page, salto: number) {
  // El selector vive en la tarjeta de «Este mes», así que desde otra pestaña su panel
  // está oculto y no se puede tocar. Se va, se cambia el mes y se vuelve: el mes es
  // de la pantalla entera, no de la pestaña, y así los tests de «Evolución» piden
  // el cambio igual que los demás.
  const pestañas = page.getByRole('tablist', { name: 'Secciones de finanzas' })
  const activa = await pestañas.getByRole('tab', { selected: true }).textContent()
  if (activa !== 'Este mes') await pestañas.getByRole('tab', { name: 'Este mes', exact: true }).click()

  // El botón que abre y el item de la lista dicen los dos «Junio 2026», así que se
  // abre por `aria-haspopup` y se elige por el rol de dentro del menú. Sin `exact`:
  // el mes de hoy lleva además un «hoy» en su nombre accesible.
  await page.getByRole('region', { name: 'Resumen del mes' })
    .locator('[aria-haspopup="menu"]').click()
  await page.getByRole('menuitemradio', { name: nombreDelMes(salto) }).click()

  if (activa && activa !== 'Este mes') await pestañas.getByRole('tab', { name: activa }).click()
  await page.waitForTimeout(200)
}

/** Hacia atrás, que es como lo piden casi todos. */
async function retroceder(page: import('@playwright/test').Page, meses: number) {
  await irAMes(page, -meses)
}

/**
 * Despliega las partidas del mes, que desde el 14-09-2026 salen plegadas: al
 * entrar se ve la cuenta del mes y debajo el día a día, y las barras están
 * detrás de un toque. Todo lo que mire dentro de ellas tiene que abrirlas antes.
 *
 * Se busca por el nombre y no por `expanded`, porque las barras de cada partida
 * también llevan `aria-expanded` y con la sección ya abierta se habría clicado
 * la primera de ellas.
 */
async function abrirPartidas(page: import('@playwright/test').Page) {
  const toggle = page.locator('section[aria-label="Partidas del mes"]')
    .getByRole('button', { name: /^Partidas/ })
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click()
}

// Desde aquí, todo lo que cuenta meses desde septiembre (sin sangrar, para no
// reescribir 670 líneas): el reloj de cada test es el de `HOY_DE_FINANZAS`.
test.describe('Finanzas con la demo de junio, a mediados de septiembre', () => {
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: HOY_DE_FINANZAS })
})

test('un mes cerrado enseña los fijos que tenía entonces, no los de hoy', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  const resumen = page.getByRole('region', { name: 'Resumen del mes' })
  // Este mes: la plantilla de hoy, 935,90 € de recibos.
  await expect(resumen).toContainText('−935,90 €')

  // Junio, que se cerró con 760 de alquiler, 61 de luz y sin seguro del coche.
  await retroceder(page, 3)
  await expect(resumen).toContainText('Junio 2026')
  await expect(resumen).toContainText('Mes cerrado')
  await expect(resumen).toContainText('−870,90 €')
  await expect(resumen).toContainText('2.259,10 €')
})

// El desglose de la tarjeta contestaba «¿cuánto?» y dejaba detrás «¿de qué?».
// Desde el 04-09-2026 los dos totales de fijos se abren, y las líneas que enseñan
// son las **de ese mes**: en junio el alquiler eran 760 € y no había seguro del
// coche. Irse a «Fijos» a mirarlo daba la respuesta de otro mes.
test('los totales de fijos se abren y enseñan las líneas de ese mes', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  const resumen = page.getByRole('region', { name: 'Resumen del mes' })
  const gastos = resumen.getByRole('button', { name: 'Gastos fijos' })
  await expect(gastos).toHaveAttribute('aria-expanded', 'false')
  await expect(resumen).not.toContainText('Seguro del coche')

  // Los cuatro recibos de la plantilla de hoy, con el signo del total que los suma.
  await gastos.click()
  await expect(gastos).toHaveAttribute('aria-expanded', 'true')
  await expect(resumen).toContainText('Seguro del coche')
  await expect(resumen).toContainText('−780,00 €')
  await expect(resumen).toContainText('−32,00 €')


  // Y en junio son los que hubo entonces, sin tocar nada más.
  await retroceder(page, 3)
  await expect(resumen).toContainText('Junio 2026')
  await expect(resumen).toContainText('−760,00 €')
  await expect(resumen).not.toContainText('Seguro del coche')

  // Los ingresos van por su lado, y en positivo.
  await resumen.getByRole('button', { name: 'Ingresos fijos' }).click()
  await expect(resumen).toContainText('Nómina de Carlos')
  await expect(resumen).toContainText('1.650,00 €')
})

// Y desde el 04-09-2026 esas líneas se tocan sin salir del mes: el desglose es
// donde se descubre que el alquiler está mal, e irse a «Fijos» a arreglarlo era
// cambiar de pestaña y volver.
//
// **Lo que se toca es el mes, no la referencia** (05-09-2026). El primer día
// abría el fijo entero, y así corregir «este mes han sido 800» dejaba el alquiler
// en 800 para siempre. En un mes cerrado no se ofrece nada: la línea es una copia
// que no sabe de qué fijo salió, y lo cerrado no se toca.
test('un gasto fijo se ajusta en el mes sin mover su referencia', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  const resumen = page.getByRole('region', { name: 'Resumen del mes' })
  await resumen.getByRole('button', { name: 'Gastos fijos' }).click()

  await resumen.getByRole('button', { name: 'Ajustar Alquiler en este mes' }).click()
  const sheet = page.getByRole('dialog', { name: /^Alquiler en / })
  await expect(sheet).toBeVisible()
  await expect(page.locator('#ajuste-mes-amount')).toHaveValue('780')

  // Al guardar, la cuenta de arriba se mueve: 935,90 − 780 + 800 = 955,90.
  await page.locator('#ajuste-mes-amount').fill('800')
  await sheet.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(resumen).toContainText('−955,90 €')
  // Y la fila cuenta las dos cifras, que es lo que distingue este mes de un mes
  // en el que el alquiler haya subido de verdad.
  await expect(resumen).toContainText('suele ser −780,00 €')

  // La referencia no se ha movido: en «Fijos» el alquiler sigue en 780.
  await page.getByRole('tab', { name: 'Fijos' }).click()
  await expect(page.getByRole('region', { name: 'Sale al mes' })).toContainText('780,00 €')

  // Y el ajuste se deshace desde donde se puso.
  await page.getByRole('tab', { name: 'Este mes', exact: true }).click()
  await resumen.getByRole('button', { name: 'Ajustar Alquiler en este mes' }).click()
  const volver = sheet.getByRole('button', { name: 'Volver a los 780,00 €' })
  // 44 px de alto: medía 42 (28-12-2026). `e2e/movil.spec.ts` no llega aquí, solo sale con un ajuste guardado.
  expect((await volver.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await volver.click()
  await expect(resumen).toContainText('−935,90 €')
  await expect(resumen).not.toContainText('suele ser')

  // En junio, cerrado, las líneas se leen y no se tocan. El desglose sigue
  // abierto de antes: cambiar de mes no lo pliega.
  await retroceder(page, 3)
  await expect(resumen).toContainText('Junio 2026')
  await expect(resumen).toContainText('−760,00 €')
  await expect(resumen.getByRole('button', { name: /^Ajustar Alquiler/ })).toHaveCount(0)
})

// El otro camino del mismo sheet: cuando lo que ha cambiado no es un mes sino lo
// de todos los meses, se llega a la referencia de un toque y sin cambiar de
// pestaña. Es lo que sostiene que el sheet corto no sea un callejón.
test('desde el ajuste del mes se llega a cambiar la referencia', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  const resumen = page.getByRole('region', { name: 'Resumen del mes' })
  await resumen.getByRole('button', { name: 'Gastos fijos' }).click()
  await resumen.getByRole('button', { name: 'Ajustar Alquiler en este mes' }).click()
  await page.getByRole('button', { name: 'Cambiar cuánto es cada mes' }).click()

  const fijo = page.getByRole('dialog', { name: 'Editar fijo' })
  await expect(fijo).toBeVisible()
  await expect(page.locator('#fixed-entry-amount')).toHaveValue('780')
  await page.locator('#fixed-entry-amount').fill('900')
  await fijo.getByRole('button', { name: 'Guardar', exact: true }).click()

  // Ahora sí se ha movido la referencia: 935,90 − 780 + 900 = 1.055,90, y sin
  // ninguna línea de «suele ser», porque este mes no lleva ajuste.
  await expect(resumen).toContainText('−1.055,90 €')
  await expect(resumen).not.toContainText('suele ser')
})

test('la partida de un mes cerrado se mide contra el límite de aquel mes', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  await abrirPartidas(page)
  const compraHoy = page.getByRole('button').filter({ hasText: 'Compra' }).first()
  await expect(compraHoy).toContainText('de 400,00 €')

  // En junio la compra eran 350 €, y se gastaron 80,55 €.
  await retroceder(page, 3)
  // Junio tiene tres partidas (350, 150 y 120), así que el importe basta para
  // señalar la de la compra sin depender de la forma de la fila.
  const partidasJunio = page.locator('section[aria-label="Partidas del mes"]')
  await expect(partidasJunio).toContainText('de 350,00 €')
  await expect(partidasJunio).toContainText('Quedan 269,45 €')
})

// Cambiar la plantilla es lo que antes reescribía el pasado. Ahora solo mueve el
// mes en curso, y es la comprobación que sostiene la decisión entera.
test('cambiar un fijo mueve este mes y no toca el que ya se cerró', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  await page.getByRole('tab', { name: 'Fijos' }).click()
  await page.getByRole('region', { name: 'Sale al mes' }).getByText('Alquiler').click()
  await page.locator('#fixed-entry-amount').fill('900')
  // Acotado al sheet: el del ajuste de mes vive montado al lado y su botón se
  // llama igual (`inert` no lo saca de las consultas por rol de Playwright).
  await page.getByRole('dialog', { name: 'Editar fijo' }).getByRole('button', { name: 'Guardar' }).click()
  await page.waitForTimeout(500)

  // Este mes lo nota al momento: 935,90 − 780 + 900 = 1.055,90.
  await page.getByRole('tab', { name: 'Este mes', exact: true }).click()
  const resumen = page.getByRole('region', { name: 'Resumen del mes' })
  await expect(resumen).toContainText('−1.055,90 €')

  // Junio sigue diciendo lo mismo que antes de tocar nada.
  await retroceder(page, 3)
  await expect(resumen).toContainText('−870,90 €')
})

// Lo congelado es **el plan**, no el día a día. El 2 de octubre te acuerdas de los
// 40 € del 29 de septiembre y tienen que caber en septiembre. Estuvieron sin caber
// un rato el 02-09-2026, por confundir las dos cosas.
test('en un mes cerrado se sigue pudiendo apuntar, pero no tocar sus partidas', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)
  await retroceder(page, 3)

  // El plan está congelado: ni se crean partidas ni se editan las que hay. Sí se
  // abren, que es mirar y no tocar: dentro salen sus líneas y no el enlace de
  // editar, que es lo único que cambiaría el plan.
  await expect(page.getByRole('button', { name: 'Nueva partida' })).toHaveCount(0)
  await abrirPartidas(page)
  const partidas = page.locator('section[aria-label="Partidas del mes"]')
  await partidas.getByRole('button').filter({ hasText: 'Compra' }).first().click()
  await expect(partidas).toContainText('Compra semanal')
  await expect(partidas.getByRole('button', { name: 'Editar partida' })).toHaveCount(0)

  // Pero el día a día sigue abierto, y lo apuntado cae en el mes que se mira.
  await page.getByRole('button', { name: 'Nuevo apunte' }).click()
  await page.locator('#expense-amount').fill('40')
  await page.locator('#expense-description').fill('Se me olvidó apuntarlo')
  await page.getByRole('button', { name: 'Apuntar gasto' }).click()
  await page.waitForTimeout(500)

  await expect(page.getByText('Se me olvidó apuntarlo')).toBeVisible()
  const resumen = page.getByRole('region', { name: 'Resumen del mes' })
  await expect(resumen).toContainText('Junio 2026')
  // Los fijos congelados no se han movido; solo lo gastado.
  await expect(resumen).toContainText('−870,90 €')
})

// El atajo para preparar el mes que viene, y su vuelta atrás.
test('el mes se puede dar por cerrado a mano, y deshacerlo', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  const resumen = page.getByRole('region', { name: 'Resumen del mes' })
  await expect(resumen).not.toContainText('Mes cerrado')

  // Un diálogo, no el doble toque del resto de la app: lo que cambia es el mes
  // entero y fuera de la vista, así que hay que poder contarlo antes.
  const cerrar = page.getByRole('button', { name: /Cerrar mes/ })
  await cerrar.click()
  await expect(page.getByRole('dialog', { name: 'Cerrar mes' })).toContainText('el día 1 se cierra solo')
  await page.getByRole('button', { name: 'Sí, cerrar el mes' }).click()
  await page.waitForTimeout(500)
  await expect(resumen).toContainText('Mes cerrado')
  // Y la cifra lo dice también (27-12-2026): decía «queda este mes» bajo la pastilla de «Cerrado».
  await expect(resumen.locator('[data-estado-del-mes]')).toHaveText('Cerrado')
  await expect(resumen.locator('[data-frase-del-saldo]')).toHaveText(/^(queda|de más) este mes, ya cerrado$/)

  // Y desde aquí, tocar la plantilla ya no mueve este mes.
  await page.getByRole('tab', { name: 'Fijos' }).click()
  await page.getByRole('region', { name: 'Sale al mes' }).getByText('Alquiler').click()
  await page.locator('#fixed-entry-amount').fill('900')
  // Acotado al sheet: el del ajuste de mes vive montado al lado y su botón se
  // llama igual (`inert` no lo saca de las consultas por rol de Playwright).
  await page.getByRole('dialog', { name: 'Editar fijo' }).getByRole('button', { name: 'Guardar' }).click()
  await page.waitForTimeout(500)
  await page.getByRole('tab', { name: 'Este mes', exact: true }).click()
  await expect(resumen).toContainText('−935,90 €')

  // Reabrirlo lo devuelve a seguir la plantilla, ya con los 900.
  await page.getByRole('button', { name: /Reabrir mes/ }).click()
  await page.waitForTimeout(500)
  await expect(resumen).not.toContainText('Mes cerrado')
  await expect(resumen).toContainText('−1.055,90 €')
  await expect(resumen.locator('[data-estado-del-mes]')).toHaveText('En curso')
  await expect(resumen.locator('[data-frase-del-saldo]')).toHaveText(/^(queda|de más) este mes$/)
})

// Un mes pasado no se «reabre» —no vuelve a seguir la plantilla— pero sí se
// puede poner a cero: es la salida para un mes que se cerró de oficio con una
// plantilla que en aquel mes no existía (03-09-2026).
test('un mes que ya terminó no vuelve a la plantilla, pero se puede poner a cero', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)
  await retroceder(page, 1)
  await expect(page.getByRole('button', { name: /Reabrir mes/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Cerrar mes/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Poner el mes a cero/ })).toBeVisible()
})

// Y ponerlo a cero de verdad: agosto deja de decir «mes cerrado» con unos fijos
// que nadie pagó y pasa a decir que de ese mes no se guardó nada.
test('poner un mes pasado a cero le quita el plan y no toca lo apuntado', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)
  await retroceder(page, 1)

  const resumen = page.getByRole('region', { name: 'Resumen del mes' })
  await expect(resumen).toContainText('Agosto 2026')
  await expect(resumen).toContainText('Mes cerrado')

  // Con diálogo, y el diálogo dice lo que **no** se toca.
  await page.getByRole('button', { name: /Poner el mes a cero/ }).click()
  await expect(page.getByRole('dialog', { name: 'Poner el mes a cero' })).toContainText('no se toca')
  await page.getByRole('button', { name: 'Sí, ponerlo a cero' }).click()
  await page.waitForTimeout(500)

  await expect(resumen).toContainText('no se guardó ningún fijo')
  await expect(resumen).not.toContainText('Mes cerrado:')
  // Y ya no se ofrece ponerlo a cero otra vez: no queda nada que quitar.
  await expect(page.getByRole('button', { name: /Poner el mes a cero/ })).toHaveCount(0)

  // Y aguanta la recarga, que es donde estaba la trampa: el plan se vacía en vez
  // de borrarse justamente para que el cierre automático no lo vuelva a cerrar.
  await page.reload()
  await page.waitForTimeout(800)
  await retroceder(page, 1)
  await expect(resumen).toContainText('Agosto 2026')
  await expect(resumen).toContainText('no se guardó ningún fijo')
})

// Un mes que no ha llegado **está en cero mientras esté vacío**. Hasta el
// 02-09-2026 octubre se veía igual que septiembre, con su «quedan 2.194 €»; el
// 03-09-2026 lo puso en cero y escondió la previsión detrás de un enlace, porque
// una cifra ahí se lee como un saldo aunque debajo diga que no.
test('un mes que aún no ha empezado sale en cero, y las cuentas se piden', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  await irAMes(page, 1)

  const resumen = page.getByRole('region', { name: 'Resumen del mes' })
  await expect(resumen).toContainText('aún no ha empezado')
  await expect(resumen).toContainText('0,00 €')
  await expect(resumen).not.toContainText('2.194,10 €')
  await expect(page.getByText('Nada apuntado todavía')).toBeVisible()
  // Lo que no se puede es cerrar un mes que no ha pasado.
  await expect(page.getByRole('button', { name: /Cerrar mes/ })).toHaveCount(0)
  // Sin las cuentas pedidas no hay partidas que medir.
  await expect(page.locator('section[aria-label="Partidas del mes"]')).toHaveCount(0)

  // Las cuentas sí se piden, y entonces habla en condicional.
  await page.getByRole('button', { name: /Ver las cuentas de/ }).click()
  await page.waitForTimeout(300)
  await expect(resumen).toContainText('quedaría ese mes')
  await expect(resumen).toContainText('2.194,10 €')
  await expect(page.locator('section[aria-label="Partidas del mes"]')).toBeVisible()

  // Y volviendo al mes de hoy, que está en la tira como todos, todo lo de siempre.
  await irAMes(page, 0)
  await expect(resumen).toContainText('queda este mes')
})

// Lo que el 03-09-2026 no dejaba y el 04-09-2026 sí: apuntar en un mes que aún no
// ha llegado. El caso es el IBI de octubre, y la pregunta que contesta es si
// octubre cuadra **contándolo**; una tarea no suma en la cuenta del mes.
test('en un mes que no ha empezado se puede apuntar lo que sabes que va a llegar', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  await irAMes(page, 1)
  const resumen = page.getByRole('region', { name: 'Resumen del mes' })
  await expect(resumen).toContainText('0,00 €')

  // El `+` está, al contrario que hasta el 04-09-2026.
  await page.getByRole('button', { name: 'Nuevo apunte' }).click()
  await page.locator('#expense-amount').fill('420')
  await page.locator('#expense-description').fill('IBI')
  await page.getByRole('button', { name: 'Apuntar gasto' }).click()
  await page.waitForTimeout(500)

  // El mes deja de estar en cero y lo dice con sus palabras: no ha pasado, así
  // que no es «gastado», es lo que ya sabes que va a salir de ahí.
  await expect(resumen).toContainText('420,00 €')
  await expect(resumen).toContainText('apuntado para ese mes')
  await expect(resumen).not.toContainText('aún no ha empezado')
  await expect(page.getByText('IBI')).toBeVisible()

  // Y con las cuentas pedidas, el gasto entra en lo que quedaría: 2.194,10 − 420.
  await page.getByRole('button', { name: /Ver las cuentas de/ }).click()
  await page.waitForTimeout(300)
  await expect(resumen).toContainText('1.774,10 €')
  await expect(resumen).toContainText('quedaría ese mes')
})

// Agosto no está sembrado: si sale como cerrado es que el cierre automático se
// ha ejecutado solo al abrir la app, que es todo lo que se le pide.
test('el mes pasado se cierra solo al abrir la app', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  await retroceder(page, 1)
  const resumen = page.getByRole('region', { name: 'Resumen del mes' })
  await expect(resumen).toContainText('Agosto 2026')
  await expect(resumen).toContainText('Mes cerrado')
  await expect(resumen).not.toContainText('no se guardó el plan')
})

// ─── El resumen ──────────────────────────────────────────────────────────────

/**
 * El desglose **del mes**, que desde el 14-09-2026 no es el único: al lado vive el
 * del año entero («En 2026: en qué se va»). El `(?!En )` es lo que los separa, y
 * está escrito así y no con el nombre del mes porque estos tests navegan meses.
 */
const DESGLOSE_DEL_MES = /^(?!En )\S+ \d{4}: en qué se va$/

test('el resumen dibuja la serie de meses y en qué se va el dinero', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)
  const estadisticas = page.getByRole('tab', { name: 'Estadísticas' })
  const serie = page.getByRole('region', { name: 'Cómo van los meses', includeHidden: true })
  await expect(serie).toHaveCount(0)
  await estadisticas.click()

  // La serie: junio y julio vienen cerrados en la demo y agosto lo cierra la app
  // al arrancar. Los números viven en la tabla plegada, que es la que hace que el
  // dibujo no sea lo único que dice el dato.
  await serie.getByText('Ver los números').click()
  // Junio: 3.130 de nóminas + 120 de un ingreso apuntado, contra 870,90 de fijos
  // congelados + 291,45 de gastos. La serie cuenta los fijos **y** lo apuntado,
  // que es lo que hace que la barra sea el mes entero y no solo su plan.
  const junio = serie.getByRole('row', { name: /Junio/ })
  await expect(junio).toContainText('3.250,00 €')
  await expect(junio).toContainText('−1.162,35 €')
  await expect(junio).toContainText('2.087,65 €')
  // De ese mes no hay plan guardado, así que no puede salir en la serie.
  await expect(serie.getByRole('row', { name: /Mayo/ })).toHaveCount(0)

  // Y el desglose del mes que se está mirando. **No está vacío aunque no se haya
  // apuntado nada** (04-09-2026): los gastos fijos entran en el reparto, así que
  // septiembre dice que se han ido los 935,90 € de recibos, con el alquiler
  // llevándose el 83 % del mes.
  const enQue = page.getByRole('region', { name: DESGLOSE_DEL_MES })
  await expect(enQue).toContainText('Se han ido 935,90 €')
  await expect(enQue).toContainText('Alquiler')
  await expect(enQue).toContainText('83 %')

  await page.getByRole('tab', { name: 'Este mes', exact: true }).click()
  await expect(serie).toHaveCount(0)
  await estadisticas.click()
  await expect(junio).toBeVisible()
})

// Los dos bloques que entraron el 04-09-2026 con «Evolución». El del ritmo es el
// único de la pestaña que habla del mes en curso y no del que se esté mirando: la
// pregunta «¿voy bien?» solo tiene respuesta mientras el mes está en marcha.
test('«Evolución» enseña el ritmo del mes y en qué se reparte lo que entra', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)
  await page.getByRole('tab', { name: 'Estadísticas' }).click()

  // El ritmo compara con los meses cerrados, y la demo trae junio con gastos.
  const ritmo = page.getByRole('region', { name: 'Cómo va el mes' })
  await expect(ritmo).toContainText('sueles llevar')
  await expect(ritmo).toContainText('Lo de siempre')

  // De cada 100 € que entran: 3.130 de nóminas, 935,90 de recibos, 2.194,10 que
  // quedan. Las partes van escritas, no solo dibujadas.
  const entra = page.getByRole('region', { name: /de cada 100/ })
  await expect(entra).toContainText('3.130,00 €')
  await expect(entra).toContainText('Gastos fijos')
  await expect(entra).toContainText('935,90 €')
  await expect(entra).toContainText('2.194,10 €')
  await expect(entra).toContainText('70 %')

  // En un mes que ya pasó no hay ritmo que juzgar, y el bloque no se pinta.
  await irAMes(page, -3)
  await expect(page.getByRole('region', { name: 'Cómo va el mes' })).toHaveCount(0)
  // Los otros sí siguen al mes que se mira.
  await expect(page.getByRole('region', { name: DESGLOSE_DEL_MES })).toContainText('Junio 2026')
})

// ─── Los tres bloques del año (14-09-2026) ───────────────────────────────────
//
// «Estadísticas» solo hablaba del mes que se estuviera mirando, salvo la serie.
// Estos tres contestan del año, que es la pregunta con la que se entra aquí.

test('la cabecera del año suma los meses que hay, y dice cuántos son', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)
  await page.getByRole('tab', { name: 'Estadísticas' }).click()

  const año = page.getByRole('region', { name: 'En 2026', exact: true })
  await expect(año).toContainText('Ha entrado')
  await expect(año).toContainText('Se ha quedado')

  // La demo tiene cuatro meses con datos —junio, julio, agosto y el de hoy— y
  // decirlo es la mitad del bloque: «de media quedan X» sobre cuatro meses y
  // sobre doce no son la misma frase.
  await expect(año).toContainText('Sobre 4 meses')
  await expect(año).toContainText('de media quedan')

  // Y las tres cifras cuadran entre ellas, que es lo único que no puede fallar:
  // lo que queda es lo que entró menos lo que salió.
  const texto = (await año.textContent()) ?? ''
  const cifras = [...texto.matchAll(/−?[\d.]+,\d{2} €/g)].map(m => m[0])
  const aCentimos = (s: string) =>
    Number(s.replace('−', '-').replace(' €', '').replace(/\./g, '').replace(',', ''))
  expect(aCentimos(cifras[0]) + aCentimos(cifras[1])).toBe(aCentimos(cifras[2]))
})

// La pregunta que hasta hoy solo se contestaba yendo mes a mes con la tira:
// «¿cuánto llevamos en esto?».
test('el desglose del año suma todos los meses, no el que se mira', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)
  await page.getByRole('tab', { name: 'Estadísticas' }).click()

  const delAño = page.getByRole('region', { name: 'En 2026: en qué se va' })
  const delMes = page.getByRole('region', { name: DESGLOSE_DEL_MES })

  // El alquiler del año son los de junio, julio, agosto y septiembre juntos:
  // 760 + 780 + 780 + 780. El del mes, uno solo.
  await expect(delAño).toContainText('3.100,00 €')
  await expect(delMes).toContainText('780,00 €')

  // Y lo que dice el desglose del año es lo mismo que la cabecera dice que ha
  // salido: dos cuentas distintas que tienen que dar lo mismo.
  const salido = ((await page.getByRole('region', { name: 'En 2026', exact: true }).textContent()) ?? '')
    .match(/−([\d.]+,\d{2}) €/)![1]
  await expect(delAño).toContainText(`Se han ido ${salido} €`)
})

// Ordena por dinero y no por veces, que es lo que lo separa de las sugerencias
// de apuntar. Y solo cuenta lo que se repite: un gasto único es una compra.
test('«lo que más se repite» aparece al repetir un apunte, con sus tres cifras', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  // La demo no trae ningún concepto repetido a propósito —sus siete apuntes son
  // siete cosas distintas—, así que el bloque no está hasta que lo hay.
  await page.getByRole('tab', { name: 'Estadísticas' }).click()
  await expect(page.getByRole('region', { name: /lo que más se repite/ })).toHaveCount(0)

  await page.getByRole('tab', { name: 'Este mes', exact: true }).click()
  for (const importe of ['40', '60']) {
    await page.getByRole('button', { name: 'Nuevo apunte' }).click()
    await page.locator('#expense-amount').fill(importe)
    await page.locator('#expense-description').fill('Panadería')
    await page.getByRole('button', { name: 'Apuntar gasto' }).click()
    await page.waitForTimeout(400)
  }

  await page.getByRole('tab', { name: 'Estadísticas' }).click()
  const repetidos = page.getByRole('region', { name: 'En 2026: lo que más se repite' })
  await expect(repetidos).toContainText('Panadería')
  await expect(repetidos).toContainText('2 veces')
  await expect(repetidos).toContainText('50,00 € de media')
  await expect(repetidos).toContainText('100,00 €')
})

// La variación es lo que convierte el desglose en una señal: sin ella, «Compra
// 100 €» no dice si eso es mucho para esta casa.
test('cada partida dice cuánto ha cambiado desde el mes pasado', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  // En julio no hay nada y en junio la compra fueron 80,55 €. Cien en julio son
  // un 24 % más, y es lo que tiene que decir la fila.
  await irAMes(page, -2)
  await page.getByRole('button', { name: 'Nuevo apunte' }).click()
  await page.locator('#expense-amount').fill('100')
  await page.locator('#expense-description').fill('Compra del mes')
  await abrirDetallesDeApunte(page)
  await page.getByRole('dialog').getByRole('button', { name: /Compra/ }).click()
  await page.getByRole('button', { name: 'Apuntar gasto' }).click()
  await page.waitForTimeout(500)

  await page.getByRole('tab', { name: 'Estadísticas' }).click()
  const enQue = page.getByRole('region', { name: DESGLOSE_DEL_MES })
  // Con palabras y en su renglón, no como un «+24 %» pegado al porcentaje del mes:
  // eran dos cifras con el mismo símbolo significando cosas distintas, y era lo que
  // hacía el bloque ilegible.
  await expect(enQue).toContainText('24 % más que en junio')

  // Y en junio no hay con qué comparar —mayo no existe—, así que no se inventa un
  // «+100 %»: no se escribe nada.
  await irAMes(page, -3)
  await expect(enQue).toContainText('Compra')
  await expect(enQue).not.toContainText('que en mayo')
})

test('el resumen sigue al mes que se esté mirando', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)
  await retroceder(page, 3)

  await page.getByRole('tab', { name: 'Estadísticas' }).click()
  // Junio: 870,90 € de fijos congelados más 291,45 € apuntados, 1.162,35 € en
  // total. Los fijos entran desde el 04-09-2026, y por eso el alquiler se lleva el
  // 65 % del mes; antes el bloque decía «291,45 €» y el alquiler no salía.
  const enQueSeVa = page.getByRole('region', { name: DESGLOSE_DEL_MES })
  await expect(enQueSeVa).toContainText('Junio 2026')
  await expect(enQueSeVa).toContainText('Se han ido 1.162,35 €')
  await expect(enQueSeVa).toContainText('Alquiler')
  await expect(enQueSeVa).toContainText('65 %')
  await expect(enQueSeVa).toContainText('Compra')
  // Y lo que no cae en ninguna partida sale igual.
  await expect(enQueSeVa).toContainText('Sin partida')
})

test('dos presupuestos para lo mismo se comparan juntos', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)
  await page.getByRole('tab', { name: 'Presupuestos' }).click()

  // La caldera viene sembrada con tres, uno de ellos descartado. El más barato
  // de los que siguen vivos es el de Clima Ruiz.
  const caldera = page.getByRole('region', { name: 'Cambiar la caldera' })
  await expect(caldera).toBeVisible()
  await expect(caldera.getByText('Más barato')).toBeVisible()
  await expect(caldera.getByText('Más barato').locator('xpath=ancestor::p[1]')).toContainText('Clima Ruiz')

  // Al aceptar uno, el grupo queda decidido y la marca del barato desaparece:
  // no se le reprocha a nadie la decisión que acaba de tomar.
  await caldera.getByRole('button', { name: 'Aceptar Clima Ruiz' }).click()
  await page.waitForTimeout(500)
  await expect(caldera).toContainText('Decidido')
  await expect(caldera.getByText('Más barato')).toHaveCount(0)
})

// ─── Buscar, agrupar y apuntar sin teclearlo todo (14-09-2026) ────────────────
//
// Lo que faltaba para cerrar la sección, y las tres cosas se comprueban en el
// navegador porque las tres son de pantalla: que lo encontrado cruce los meses,
// que el día a día se lea por días y que lo que ya se apuntó otra vez se ofrezca.

test('el buscador cruza los meses y dice cuánto suma lo encontrado', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  // La demo está sembrada en junio y el mes que se abre es el de hoy, vacío: si
  // la búsqueda solo mirara el mes abierto, esto no encontraría nada.
  const buscador = page.getByLabel('Buscar en los apuntes')
  await buscador.fill('farmacia')
  await page.waitForTimeout(300)

  const panel = page.locator('#panel-mes')
  await expect(panel).toContainText('1 apunte con «farmacia»')
  await expect(panel).toContainText('Se han ido 12,30 €')
  // Agrupado por su mes, que es lo primero que hace falta saber de un resultado.
  await expect(panel).toContainText('Junio')
  // Y mientras se busca, la cuenta del mes no está: habla de un mes y lo que hay
  // debajo ya no es de ninguno.
  await expect(panel.getByLabel('Resumen del mes')).toHaveCount(0)

  // Busca también por el nombre de la partida, no solo por lo que se escribió.
  await buscador.fill('coche')
  await page.waitForTimeout(300)
  await expect(panel).toContainText('Gasolina')
  await expect(panel).toContainText('Taller: cambio de aceite')

  // Al vaciarlo vuelve el mes de siempre.
  await buscador.fill('')
  await page.waitForTimeout(300)
  await expect(panel.getByLabel('Resumen del mes')).toBeVisible()
})

test('«El día a día» va por días, con lo que se fue en cada uno', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)
  // Atrás hasta junio, que es donde están los apuntes de la demo.
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Mes anterior' }).click()
  await page.waitForTimeout(300)

  const dia = page.locator('section[aria-label="El día a día"]')
  // El martes 16 tuvo dos apuntes —la compra y la farmacia— y su rótulo los suma.
  await expect(dia.getByRole('heading', { name: 'Martes 16' })).toBeVisible()
  await expect(dia).toContainText('74,70 €')

  // Y la fila ya no repite la fecha que dice el rótulo de su día.
  const fila = dia.getByRole('button', { name: /Compra semanal/ })
  await expect(fila).not.toContainText('16 jun')
})

test('lo que ya se apuntó otra vez se ofrece, con su partida', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)

  // Dos veces lo mismo, que es lo que hace una casa: la compra de cada semana.
  for (const dia of ['01', '08']) {
    await page.getByRole('button', { name: 'Nuevo apunte' }).click()
    await page.locator('#expense-amount').fill('62,40')
    await abrirDetallesDeApunte(page)
    await page.locator('#expense-date').fill(`2026-09-${dia}`)
    await page.locator('#expense-description').fill('Compra semanal')
    await page.getByRole('button', { name: 'Compra', exact: true }).click()
    await page.getByRole('button', { name: 'Apuntar gasto' }).click()
    await page.waitForTimeout(500)
  }

  // A la tercera ya no hay que escribirlo: está ahí, y trae la partida detrás.
  await page.getByRole('button', { name: 'Nuevo apunte' }).click()
  const sheet = page.getByRole('dialog', { name: 'Nuevo apunte' })
  await expect(sheet).toContainText('Lo de siempre')
  await sheet.getByRole('button', { name: 'Compra semanal' }).click()

  await expect(page.locator('#expense-description')).toHaveValue('Compra semanal')
  await expect(sheet.locator('summary')).toContainText('Compra')
  await abrirDetallesDeApunte(page)
  // Y la partida queda elegida sin tocarla: el chip de «Compra» se pinta como
  // seleccionado, que es lo que `SelectChip` hace con el fondo de marca.
  await expect(sheet.getByRole('button', { name: 'Compra', exact: true }))
    .toHaveClass(/bg-primary-strong/)
})

test('un presupuesto aceptado se apunta en el mes que se paga', async ({ page }) => {
  await page.goto('/finances')
  await page.waitForTimeout(800)
  await page.getByRole('tab', { name: 'Presupuestos' }).click()

  // «Pintar el salón» viene sembrado ya aceptado, con los 620 € de Pinturas Nieto.
  const salon = page.getByRole('region', { name: 'Pintar el salón' })
  await salon.getByRole('button', { name: 'Apuntar el gasto de Pinturas Nieto' }).click()

  // El formulario de siempre, con lo que consta del presupuesto ya escrito.
  const sheet = page.getByRole('dialog', { name: 'Nuevo apunte' })
  await expect(sheet).toBeVisible()
  await expect(page.locator('#expense-amount')).toHaveValue('620')
  await expect(page.locator('#expense-description')).toHaveValue('Pintar el salón')

  // Y al guardarlo se va a verlo donde ha caído, que es lo que contesta la
  // pregunta por la que se apunta: si el mes cuadra contándolo.
  await page.getByRole('button', { name: 'Apuntar gasto' }).click()
  await page.waitForTimeout(500)
  await expect(page.getByRole('tab', { name: 'Este mes' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('section[aria-label="El día a día"]')).toContainText('Pintar el salón')
})

})

// «Los que más repetís» en Comidas (24-12-2026): sin teclear nada es **un desplegable** (`PLATOS_MAS_REPETIDOS`) y no
// una tanda de chips a la vista; elegir un plato lo escribe en el campo, y al teclear vuelve el catálogo de chips.
test('al apuntar una comida, «Los que más repetís» es un desplegable que rellena el plato', async ({ page }) => {
  await page.goto('/meals')
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: 'Añadir comida' }).first().click()
  const hoja = page.getByRole('dialog', { name: 'Añadir comida' })
  await page.waitForTimeout(600)
  const desplegable = hoja.getByRole('combobox', { name: 'Los que más repetís' })
  await expect(desplegable).toBeVisible()
  const opciones = await desplegable.locator('option').allTextContents()
  // Ningún chip de plato a la vista: los platos solo están en el desplegable.
  await expect(hoja.getByRole('button', { name: opciones[1], exact: true })).toHaveCount(0)
  expect(opciones.length, 'el rótulo y al menos un plato').toBeGreaterThan(1)
  expect(opciones.length - 1, 'solo los más repetidos').toBeLessThanOrEqual(20)

  // Elegir uno lo escribe en el campo.
  await desplegable.selectOption({ index: 1 })
  await expect(hoja.locator('#meal-name')).toHaveValue(opciones[1])

  // Al teclear sigue siendo el catálogo en chips: lo que coincide.
  await hoja.locator('#meal-name').fill('a')
  await expect(hoja.getByText(/^Ya lo habéis hecho \(\d+\)$/)).toBeVisible()
})
