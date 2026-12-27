import { test, expect } from '@playwright/test'
import {
  isValidEmail,
  normalizeEmail,
  validateChildDraft,
  validateEventDraft,
  validateFamilyName,
  validateListDraft,
  validateListItemDraft,
  validateMealDraft,
  validateTaskDraft,
  safeNextPath,
  vueltaTrasEntrar,
  loginConVuelta,
} from '@/lib/validators'

// Los sheets delegan aquí su validación, así que estas reglas son las que ve el
// usuario al pulsar Guardar. Convenio: null = válido, string = mensaje de error.

test.describe('email', () => {
  test('normaliza recortando y pasando a minúsculas', () => {
    expect(normalizeEmail('  Foo@Example.COM ')).toBe('foo@example.com')
  })

  test('acepta direcciones normales', () => {
    for (const e of ['a@b.co', 'nombre.apellido@dominio.es', '  MAYUS@dominio.com  ']) {
      expect(isValidEmail(e)).toBe(true)
    }
  })

  test('rechaza las que no tienen forma de email', () => {
    for (const e of ['', 'suelto', 'sin@dominio', 'sin.arroba.com', 'a b@c.com', '@dominio.com']) {
      expect(isValidEmail(e)).toBe(false)
    }
  })
})

test.describe('validateFamilyName', () => {
  test('rechaza vacío o solo espacios', () => {
    expect(validateFamilyName('')).not.toBeNull()
    expect(validateFamilyName('   ')).not.toBeNull()
  })

  test('acepta un nombre con contenido', () => {
    expect(validateFamilyName('Familia García')).toBeNull()
  })
})

test.describe('validateChildDraft', () => {
  test('exige nombre', () => {
    expect(validateChildDraft({ name: '  ', birth_date: '', color: '#fff', kind: 'hijo' })).not.toBeNull()
    expect(validateChildDraft({ name: 'Ana', birth_date: '', color: '#fff', kind: 'hijo' })).toBeNull()
  })
})

test.describe('validateMealDraft', () => {
  const base = { date: '2026-08-03', slot: 'lunch' as const, name: 'Arroz', second_course: '', dessert: '', notes: '' }

  test('exige fecha y nombre de plato', () => {
    expect(validateMealDraft({ ...base, date: '' })).not.toBeNull()
    expect(validateMealDraft({ ...base, name: '   ' })).not.toBeNull()
    expect(validateMealDraft(base)).toBeNull()
  })
})

test.describe('validateEventDraft', () => {
  const base = {
    title: 'Cita', description: '', date: '2026-08-03',
    all_day: false, start_time: '10:00', end_time: '', child_id: null, member_id: null,
    kind: 'evento' as const, end_date: '', birth_year: '', remind_before_minutes: null,
  }

  // Un cumpleaños es el nombre de alguien y, opcionalmente, el año en que
  // nació: sin nombre no hay a quién felicitar, y un año imposible daría una
  // edad absurda en la tarjeta de hoy.
  test('un cumpleaños necesita de quién es', () => {
    expect(validateEventDraft({ ...base, kind: 'cumple', title: '  ' })).not.toBeNull()
    expect(validateEventDraft({ ...base, kind: 'cumple', title: 'Abuela Carmen' })).toBeNull()
  })

  test('el año de nacimiento es opcional, pero tiene que ser posible', () => {
    const cumple = { ...base, kind: 'cumple' as const, title: 'Abuela Carmen', date: '2026-08-27' }
    expect(validateEventDraft({ ...cumple, birth_year: '' })).toBeNull()
    expect(validateEventDraft({ ...cumple, birth_year: '1949' })).toBeNull()
    expect(validateEventDraft({ ...cumple, birth_year: '1800' })).not.toBeNull()
    // Posterior al día que se celebra: la edad saldría negativa.
    expect(validateEventDraft({ ...cumple, birth_year: '2030' })).not.toBeNull()
    expect(validateEventDraft({ ...cumple, birth_year: 'mil' })).not.toBeNull()
  })

  test('exige título y fecha', () => {
    expect(validateEventDraft({ ...base, title: ' ' })).not.toBeNull()
    expect(validateEventDraft({ ...base, date: '' })).not.toBeNull()
  })

  // Unas vacaciones o un descanso ya dicen lo que son por el tipo, así que el
  // título no se pide. `eventTitleOr` les pone nombre al guardar.
  test('en vacaciones y descansos el título es opcional', () => {
    expect(validateEventDraft({ ...base, kind: 'vacaciones', all_day: true, title: '', end_date: '2026-08-10' })).toBeNull()
    expect(validateEventDraft({ ...base, kind: 'descanso', all_day: true, title: '   ', end_date: '2026-08-04' })).toBeNull()
  })

  test('en un plan el título sigue siendo obligatorio', () => {
    expect(validateEventDraft({ ...base, kind: 'evento', title: '' })).not.toBeNull()
  })

  test('rechaza que la hora de fin no sea posterior a la de inicio', () => {
    expect(validateEventDraft({ ...base, start_time: '10:00', end_time: '09:00' })).not.toBeNull()
    expect(validateEventDraft({ ...base, start_time: '10:00', end_time: '10:00' })).not.toBeNull()
    expect(validateEventDraft({ ...base, start_time: '10:00', end_time: '11:00' })).toBeNull()
  })

  test('un aviso pide la hora de inicio: sin ella no hay cuándo avisar', () => {
    expect(validateEventDraft({ ...base, start_time: '', remind_before_minutes: 30 })).not.toBeNull()
    expect(validateEventDraft({ ...base, start_time: '10:00', remind_before_minutes: 30 })).toBeNull()
  })

  test('sin aviso, un plan sin hora sigue siendo válido', () => {
    expect(validateEventDraft({ ...base, start_time: '', remind_before_minutes: null })).toBeNull()
  })

  test('en todo el día el aviso se descarta y no estorba', () => {
    expect(validateEventDraft({ ...base, all_day: true, start_time: '', remind_before_minutes: 30 })).toBeNull()
  })

  test('en eventos de todo el día las horas no importan', () => {
    expect(validateEventDraft({ ...base, all_day: true, start_time: '10:00', end_time: '09:00' })).toBeNull()
  })

  test('sin hora de fin es válido', () => {
    expect(validateEventDraft({ ...base, end_time: '' })).toBeNull()
  })

  // Rellenar solo "hasta" pasaba la validación —cualquier hora es mayor que la
  // cadena vacía— y el evento acababa guardado empezando a las 00:00.
  test('rechaza una hora de fin sin hora de inicio', () => {
    expect(validateEventDraft({ ...base, start_time: '', end_time: '10:00' })).not.toBeNull()
    expect(validateEventDraft({ ...base, start_time: '', end_time: '' })).toBeNull()
    expect(validateEventDraft({ ...base, all_day: true, start_time: '', end_time: '10:00' })).toBeNull()
  })
})

test.describe('validateTaskDraft', () => {
  const base = {
    title: 'Tarea', notes: '', priority: 'medium' as const,
    due_date: '2026-08-03', recurrence: 'none' as const, recurrence_end: '',
    child_id: null, member_id: null,
  }

  test('exige título', () => {
    expect(validateTaskDraft({ ...base, title: '  ' })).not.toBeNull()
    expect(validateTaskDraft(base)).toBeNull()
  })

  test('rechaza que la recurrencia acabe antes de empezar', () => {
    expect(validateTaskDraft({
      ...base, recurrence: 'weekly', due_date: '2026-08-10', recurrence_end: '2026-08-03',
    })).not.toBeNull()
  })

  test('acepta que la recurrencia acabe después', () => {
    expect(validateTaskDraft({
      ...base, recurrence: 'weekly', due_date: '2026-08-03', recurrence_end: '2026-08-10',
    })).toBeNull()
  })

  test('sin recurrencia no comprueba las fechas de la serie', () => {
    expect(validateTaskDraft({
      ...base, recurrence: 'none', due_date: '2026-08-10', recurrence_end: '2026-08-03',
    })).toBeNull()
  })
})

test.describe('listas', () => {
  test('validateListDraft exige nombre', () => {
    expect(validateListDraft({ name: ' ', emoji: '📋' })).not.toBeNull()
    expect(validateListDraft({ name: 'Compra', emoji: '📋' })).toBeNull()
  })

  test('validateListItemDraft exige texto', () => {
    expect(validateListItemDraft({ text: '   ' })).not.toBeNull()
    expect(validateListItemDraft({ text: 'Leche' })).toBeNull()
  })
})

// El `?next=` de la URL lo escribe quien manda el enlace del correo, no la app.
// Sin filtrarlo, un enlace legítimo de Farpi acababa en otra web justo después
// de iniciar sesión, que es el momento en el que uno se cree lo que ve.
test.describe('safeNextPath', () => {
  test('deja pasar una ruta de la propia app', () => {
    expect(safeNextPath('/lists')).toBe('/lists')
    expect(safeNextPath('/calendar?d=2026-08-05')).toBe('/calendar?d=2026-08-05')
  })

  test('sin next, a casa', () => {
    expect(safeNextPath(null)).toBe('/home')
    expect(safeNextPath('')).toBe('/home')
    expect(safeNextPath(undefined)).toBe('/home')
  })

  test('rechaza saltar a otro dominio, escrito como se escriba', () => {
    expect(safeNextPath('https://ejemplo-falso.test/login')).toBe('/home')
    expect(safeNextPath('//ejemplo-falso.test')).toBe('/home')
    expect(safeNextPath('/\\ejemplo-falso.test')).toBe('/home')
    expect(safeNextPath('javascript:alert(1)')).toBe('/home')
  })

  // Los que el navegador borra de una URL antes de parsearla. Con el filtro
  // mirando solo el principio de la cadena, un salto de línea colado en medio
  // hacía que `/\n//otra.test` pasara y el navegador lo leyera después como
  // `///otra.test`, que es otro dominio.
  test('rechaza los caracteres que el navegador se come', () => {
    expect(safeNextPath('/\n//ejemplo-falso.test')).toBe('/home')
    expect(safeNextPath('/\t//ejemplo-falso.test')).toBe('/home')
    expect(safeNextPath('/\r\n//ejemplo-falso.test')).toBe('/home')
    expect(safeNextPath('//\nejemplo-falso.test')).toBe('/home')
    // Y lo que era una ruta de verdad sigue llegando limpia.
    expect(safeNextPath('/\nhome')).toBe('/home')
  })
})

// Quien abre un enlace a una pantalla sin sesión pasa por el login y vuelve a
// ella al entrar. Hasta el 27-12-2026 el destino se perdía y se acababa en Inicio.
test.describe('la vuelta tras entrar', () => {
  test('el login lleva la pantalla pedida, con su consulta', () => {
    expect(loginConVuelta('/lists', '?vista=falta')).toBe('/auth/login?next=%2Flists%3Fvista%3Dfalta')
    expect(loginConVuelta('/calendar', '')).toBe('/auth/login?next=%2Fcalendar')
    expect(loginConVuelta('/settings', '?seccion=casa&x=1')).toBe('/auth/login?next=%2Fsettings%3Fseccion%3Dcasa%26x%3D1')
  })

  test('Inicio, una ruta API o una rara no se apuntan', () => {
    expect(loginConVuelta('/home', '')).toBe('/auth/login')
    expect(loginConVuelta('/api/tiempo', '?lat=1')).toBe('/auth/login')
    expect(loginConVuelta('//ejemplo-falso.test', '')).toBe('/auth/login')
  })

  test('lo que se apunta es lo que se recupera', () => {
    const url = new URL(loginConVuelta('/lists', '?vista=falta'), 'https://farpi.invalid')
    expect(vueltaTrasEntrar(url.searchParams.get('next'))).toBe('/lists?vista=falta')
  })

  test('vuelve a una pantalla, nunca al login ni a una API ni fuera', () => {
    expect(vueltaTrasEntrar('/lists?vista=falta')).toBe('/lists?vista=falta')
    expect(vueltaTrasEntrar(null)).toBe('/home')
    expect(vueltaTrasEntrar('/auth/login')).toBe('/home')
    expect(vueltaTrasEntrar('/auth/callback?next=/lists')).toBe('/home')
    expect(vueltaTrasEntrar('/auth')).toBe('/home')
    expect(vueltaTrasEntrar('/api/salud')).toBe('/home')
    expect(vueltaTrasEntrar('https://ejemplo-falso.test/')).toBe('/home')
    // Que empiece igual no la convierte en una de esas.
    expect(vueltaTrasEntrar('/authors')).toBe('/authors')
  })
})
