import { test, expect } from '@playwright/test'
import { desplazamientoParaVer } from '@/lib/desplazamiento'

// Un móvil de 844 px de alto: cabecera de 56 (techo 64) y barra de abajo de 64 (suelo 772).
const PANTALLA = { techo: 64, suelo: 772, cuanto: 160 }

test.describe('desplazamientoParaVer', () => {
  test('si el principio ya se ve, no se mueve nada', () => {
    expect(desplazamientoParaVer({ ...PANTALLA, arriba: 400, alto: 500 })).toBe(0)
  })

  test('si asoma a medias, baja lo justo para ver el encabezado y las primeras filas', () => {
    // Empieza en 700: hasta 860 tiene que verse, y el suelo está en 772.
    expect(desplazamientoParaVer({ ...PANTALLA, arriba: 700, alto: 500 })).toBe(88)
  })

  test('si está entero debajo del pliegue, lo sube hasta que asome, no hasta arriba del todo', () => {
    expect(desplazamientoParaVer({ ...PANTALLA, arriba: 900, alto: 500 })).toBe(288)
  })

  test('un bloque corto solo pide verse entero', () => {
    expect(desplazamientoParaVer({ ...PANTALLA, arriba: 700, alto: 80 })).toBe(8)
  })

  test('nunca sube su borde de arriba por encima del techo', () => {
    // Una pantalla tan baja que el hueco es de 60 px: se ve lo que quepa, empezando por el encabezado.
    expect(desplazamientoParaVer({ techo: 64, suelo: 124, cuanto: 160, arriba: 300, alto: 500 })).toBe(236)
  })

  test('si se quedó por encima del techo, vuelve atrás lo justo para que asome', () => {
    expect(desplazamientoParaVer({ ...PANTALLA, arriba: 20, alto: 500 })).toBe(-44)
  })
})
