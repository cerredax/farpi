import { test, expect } from '@playwright/test'
import { EDAD_MINIMA, esVersionDeTerminos, TERMS_FECHA, TERMS_VERSION } from '@/lib/legal'
import { acceso as es } from '@/lib/i18n/es/acceso'
import { acceso as en } from '@/lib/i18n/en/acceso'

// La versión de los Términos es lo que queda apuntado en `terms_acceptances`, y la base solo admite una fecha
// AAAA-MM-DD (`check` de la tabla y de `accept_terms`). Si alguien la escribe de otra forma, nadie podría aceptarlos.

test('la versión vigente tiene la forma que admite la base', () => {
  expect(esVersionDeTerminos(TERMS_VERSION)).toBe(true)
})

test('la versión y la fecha que se enseña dicen el mismo día', () => {
  const [anio, mes, dia] = TERMS_VERSION.split('-').map(Number)
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  expect(TERMS_FECHA).toBe(`${dia} de ${meses[mes - 1]} de ${anio}`)
})

test('solo vale una fecha AAAA-MM-DD', () => {
  for (const malo of ['', '2026-12', '28-12-2026', '2026-12-28 ', 'v1', '2026/12/28', null, undefined, 20261228]) {
    expect(esVersionDeTerminos(malo), String(malo)).toBe(false)
  }
  expect(esVersionDeTerminos('2027-01-05')).toBe(true)
})

test('la edad mínima se dice igual en los dos idiomas', () => {
  expect(es.terminos.confirmoEdad(EDAD_MINIMA)).toBe('Tengo 18 años o más')
  expect(en.terminos.confirmoEdad(EDAD_MINIMA)).toBe('I am 18 or older')
  expect(es.terminos.faltaEdad(EDAD_MINIMA)).toContain(String(EDAD_MINIMA))
})
