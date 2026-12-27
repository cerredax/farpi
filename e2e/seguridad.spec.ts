import { test, expect } from '@playwright/test'

// El refuerzo de seguridad del 27-12-2026, en lo que se puede ver en modo demo.
// Lo que depende de una sesión de verdad (borrar la cuenta, revocar la sesión) se
// prueba en unitarios y en `scripts/validate-rls.mjs`; aquí, lo que hace el navegador.

// Cerrar sesión en una pestaña hace que las demás tiren lo que tienen en memoria.
// En demo no hay sesión que cerrar, así que el aviso se manda a mano desde la
// segunda pestaña, igual que lo manda `signOut` (`sesion-local.ts`).
test('el aviso de sesión cerrada hace recargar las otras pestañas', async ({ context }) => {
  const primera = await context.newPage()
  await primera.goto('/home')
  await expect(primera.getByRole('main')).toBeVisible()
  // Una marca en memoria: si la pestaña recarga, desaparece.
  await primera.evaluate(() => { (window as unknown as { __marca?: number }).__marca = 1 })

  const segunda = await context.newPage()
  await segunda.goto('/home')
  await segunda.evaluate(() => {
    const canal = new BroadcastChannel('farpi-sesion')
    canal.postMessage({ tipo: 'sesion-cerrada' })
    canal.close()
  })

  await primera.waitForFunction(() => !(window as unknown as { __marca?: number }).__marca)
})

// Un mensaje que no es el de sesión cerrada no hace nada.
test('otro mensaje en el canal de sesión no recarga nada', async ({ context }) => {
  const primera = await context.newPage()
  await primera.goto('/home')
  await expect(primera.getByRole('main')).toBeVisible()
  await primera.evaluate(() => { (window as unknown as { __marca?: number }).__marca = 1 })

  const segunda = await context.newPage()
  await segunda.goto('/home')
  await segunda.evaluate(() => {
    const canal = new BroadcastChannel('farpi-sesion')
    canal.postMessage({ tipo: 'otra-cosa' })
    canal.close()
  })
  await primera.waitForTimeout(500)
  expect(await primera.evaluate(() => (window as unknown as { __marca?: number }).__marca)).toBe(1)
})

// «De quién es» no es «quién lo ve»: la ficha lo dice al lado.
test('la ficha de un documento dice que lo ve toda la familia', async ({ page }) => {
  await page.goto('/docs')
  await page.getByRole('button', { name: 'Añadir documento' }).click()
  const hoja = page.getByRole('dialog', { name: 'Añadir documento' })
  const bloque = hoja.locator('[data-quien-lo-ve]')
  await expect(bloque).toContainText('Quién puede verlo')
  await expect(bloque).toContainText('Todas las personas con cuenta en esta familia')
})
