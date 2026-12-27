import { test, expect } from '@playwright/test'
import { CLAVES_DE_LA_CUENTA, esMensajeDeSesion, olvidarCuentaEnEsteNavegador } from '@/lib/sesion-local'

// Lo que una cuenta deja en el navegador al cerrar sesión. Se prueba con dos
// almacenes de mentira: lo que importa es qué se borra y qué se queda.

function almacen(inicial: Record<string, string>) {
  const datos = new Map(Object.entries(inicial))
  return { datos, removeItem: (clave: string) => { datos.delete(clave) } }
}

test('se lleva lo de la cuenta y deja lo del dispositivo', () => {
  const local = almacen({
    farpi_active_family: 'familia-de-otra-cuenta',
    farpi_idioma: 'es',
    farpi_avisos_apagados: '1',
    farpi_store_v1: '{"demo":true}',
  })
  const sesion = almacen({ farpi_inicio_dia_tocado: '2026-06-17', farpi_borrador_documento: '{"name":"DNI de Ana"}' })

  olvidarCuentaEnEsteNavegador(local, sesion)

  expect([...local.datos.keys()].sort()).toEqual(['farpi_avisos_apagados', 'farpi_idioma', 'farpi_store_v1'])
  expect(sesion.datos.size).toBe(0)
})

test('un almacenamiento que lanza no impide salir', () => {
  const roto = { removeItem: () => { throw new Error('bloqueado') } }
  expect(() => olvidarCuentaEnEsteNavegador(roto, roto)).not.toThrow()
  expect(() => olvidarCuentaEnEsteNavegador(undefined, undefined)).not.toThrow()
})

test('las claves de la cuenta son las que usa la app', () => {
  expect(CLAVES_DE_LA_CUENTA.local).toEqual(['farpi_active_family'])
  expect([...CLAVES_DE_LA_CUENTA.sesion].sort()).toEqual(['farpi_borrador_documento', 'farpi_inicio_dia_tocado'])
})

test('solo el aviso de sesión cerrada cuenta como tal', () => {
  expect(esMensajeDeSesion({ tipo: 'sesion-cerrada' })).toBe(true)
  for (const otro of [null, 'sesion-cerrada', { tipo: 'otra-cosa' }, {}]) {
    expect(esMensajeDeSesion(otro)).toBe(false)
  }
})
