import { test, expect } from '@playwright/test'
import {
  accionAlBorrarCuenta, confirmacionDeBorradoValida, ordenarFamiliasDelBorrado,
  type FamiliaAlBorrarCuenta, type MiembroParaBorrar,
} from '@/lib/borrado-cuenta'

// Qué le pasa a cada familia al borrar una cuenta. Es el espejo de la RPC
// `delete_account_families`: lo que la tarjeta enseña antes de borrar tiene que
// ser lo que la base hace después. Cuentas y familias inventadas.

const YO = 'u-ana'
const m = (user_id: string, role: MiembroParaBorrar['role']): MiembroParaBorrar => ({ user_id, role })

test.describe('accionAlBorrarCuenta', () => {
  test('sola en la familia: se borra entera, sea admin o no', () => {
    expect(accionAlBorrarCuenta(YO, [m(YO, 'admin')])).toBe('borrar')
    expect(accionAlBorrarCuenta(YO, [m(YO, 'member')])).toBe('borrar')
  })

  test('compartida y hay otra admin: sales y la familia sigue', () => {
    expect(accionAlBorrarCuenta(YO, [m(YO, 'admin'), m('u-luis', 'admin')])).toBe('salir')
  })

  test('compartida y eres la única admin: bloquea el borrado', () => {
    expect(accionAlBorrarCuenta(YO, [m(YO, 'admin'), m('u-luis', 'member'), m('u-eva', 'member')])).toBe('bloqueada')
  })

  test('siendo miembro normal nunca bloquea, aunque la familia no tenga otra admin', () => {
    expect(accionAlBorrarCuenta(YO, [m(YO, 'member'), m('u-luis', 'admin')])).toBe('salir')
  })
})

test.describe('ordenarFamiliasDelBorrado', () => {
  const f = (nombre: string, accion: FamiliaAlBorrarCuenta['accion']): FamiliaAlBorrarCuenta =>
    ({ id: nombre, nombre, accion, otrasPersonas: 0, contenido: null })

  test('primero lo que impide, luego lo que se borra y al final de dónde sales', () => {
    const orden = ordenarFamiliasDelBorrado([f('Casa B', 'salir'), f('Casa A', 'borrar'), f('Casa C', 'bloqueada')])
    expect(orden.map(x => x.accion)).toEqual(['bloqueada', 'borrar', 'salir'])
  })
})

test.describe('confirmacionDeBorradoValida', () => {
  const cuenta = 'ana.prueba@example.com'

  test('vale el correo de la cuenta, sin importar mayúsculas ni espacios de los lados', () => {
    expect(confirmacionDeBorradoValida('ana.prueba@example.com', cuenta)).toBe(true)
    expect(confirmacionDeBorradoValida('  Ana.Prueba@Example.com ', cuenta)).toBe(true)
  })

  test('no vale otro correo, un trozo, vacío ni algo que no sea texto', () => {
    for (const malo of ['luis@example.com', 'ana.prueba', '', undefined, null, 42, { cuenta }]) {
      expect(confirmacionDeBorradoValida(malo, cuenta)).toBe(false)
    }
  })

  test('sin cuenta contra la que comparar no confirma nada', () => {
    expect(confirmacionDeBorradoValida('', '')).toBe(false)
  })
})
