import { createClient } from '../supabase/client'
import { normalizeMealSlots } from '../meal-slots'
import { lugarValido, type LugarDelTiempo } from '../tiempo'
import { leerTodas, assertNoError, currentUserId, fail } from './shared'
import type { Family, FamilyInvite, FamilyMember, MealSlot } from '@/types'
import type { FamilyRepo, InvitesRepo, MembersRepo } from '../repos/types'
import { textosDelNavegador } from '../i18n'

type Role = 'admin' | 'member'

/**
 * La fila tal como puede llegar: sin `meal_slots` si la 019 no está aplicada, y sin
 * las columnas `weather_*` mientras no se aplique el SQL de la ciudad del tiempo.
 */
type FamilyRow = Omit<Family, 'meal_slots' | 'weather_city' | 'weather_lat' | 'weather_lon'> & {
  meal_slots?: string[] | null
  weather_city?: string | null
  weather_lat?: number | null
  weather_lon?: number | null
}

/**
 * Normaliza `meal_slots` en la frontera, que es lo que permite desplegar este
 * código antes de aplicar la 019 a mano en el SQL Editor: mientras la columna no
 * exista, `select('*')` no la trae, llega `undefined` y aquí se convierte en las
 * franjas de siempre. Arriba nadie tiene que comprobar nada. Con la ciudad del
 * tiempo pasa lo mismo: una columna ausente es «sin ciudad».
 */
function mapFamily(row: FamilyRow): Family {
  return {
    ...row,
    meal_slots: normalizeMealSlots(row.meal_slots),
    weather_city: row.weather_city ?? null,
    weather_lat: row.weather_lat ?? null,
    weather_lon: row.weather_lon ?? null,
  }
}

export const familyRepo: FamilyRepo = {
  async getFamily(familyId: string): Promise<Family | undefined> {
    const supabase = createClient()
    const { data, error } = await supabase.from('families').select('*').eq('id', familyId).maybeSingle()
    assertNoError(error)
    return data ? mapFamily(data) : undefined
  },

  async getFamilies(): Promise<Family[]> {
    const supabase = createClient()
    const data = await leerTodas<FamilyRow>(() => supabase.from('families')
      .select('*', { count: 'exact' }).order('created_at').order('id'))
    return data.map(mapFamily)
  },

  async setFamilyName(familyId: string, name: string): Promise<Family> {
    const supabase = createClient()
    const { data, error } = await supabase
      .from('families')
      .update({ name: name.trim() })
      .eq('id', familyId)
      .select('*')
      .single()
    assertNoError(error)
    return mapFamily(data)
  },

  async setFamilyMealSlots(familyId: string, slots: MealSlot[]): Promise<Family> {
    const supabase = createClient()
    const { data, error } = await supabase
      .from('families')
      .update({ meal_slots: normalizeMealSlots(slots) })
      .eq('id', familyId)
      .select('*')
      .single()
    assertNoError(error)
    return mapFamily(data)
  },

  async setFamilyWeather(familyId: string, lugar: LugarDelTiempo | null): Promise<Family> {
    // Se valida aquí y no solo en la base: el `check` rechaza lo que no cabe, pero
    // esto además deja el nombre sin espacios de sobra y las coordenadas redondeadas.
    const limpio = lugar === null ? null : lugarValido(lugar)
    if (lugar !== null && !limpio) fail(textosDelNavegador().comun.datos.operacionFallida)
    const supabase = createClient()
    const { data, error } = await supabase
      .from('families')
      .update({
        weather_city: limpio?.nombre ?? null,
        weather_lat: limpio?.lat ?? null,
        weather_lon: limpio?.lon ?? null,
      })
      .eq('id', familyId)
      .select('*')
      .single()
    assertNoError(error)
    return mapFamily(data)
  },

  async createFamily(name: string): Promise<Family> {
    const supabase = createClient()
    const { data: familyId, error } = await supabase.rpc('create_family_with_admin', { family_name: name.trim() })
    assertNoError(error)
    return familyRepo.getFamily(familyId) as Promise<Family>
  },

  // Por RPC como el alta, y por el mismo motivo: no hay policy de `delete` en
  // `families`. La RPC comprueba que quien borra es admin de esa familia y que le
  // queda alguna otra; el mensaje de esos dos casos sube tal cual a la interfaz.
  async deleteFamily(familyId: string): Promise<void> {
    const supabase = createClient()
    const { error } = await supabase.rpc('delete_family', { p_family_id: familyId })
    assertNoError(error)
  },
}

// El alta, el rol y la baja van por RPC `security definer`: la regla del último
// admin no se puede expresar con policies.
export const membersRepo: MembersRepo = {
  async getMembers(familyId: string): Promise<FamilyMember[]> {
    const supabase = createClient()
    return leerTodas<FamilyMember>(() => supabase
      .from('family_members')
      .select('*', { count: 'exact' })
      .eq('family_id', familyId)
      .order('created_at')
      .order('id'))
  },

  // No falla si no hay sesión: quien llama solo quiere saber cuál de los
  // miembros eres, y no saberlo no rompe ninguna pantalla.
  async getCurrentUserId(): Promise<string | null> {
    try {
      return await currentUserId()
    } catch {
      return null
    }
  },

  async updateMemberProfile(id: string, name: string, color: string | null): Promise<void> {
    const supabase = createClient()
    const { error } = await supabase.rpc('update_family_member_profile', {
      p_member_id: id,
      p_display_name: name.trim(),
      p_color: color,
    })
    assertNoError(error)
  },

  async updateMemberRole(id: string, role: Role): Promise<void> {
    const supabase = createClient()
    const { error } = await supabase.rpc('update_family_member_role', { p_member_id: id, p_role: role })
    assertNoError(error)
  },

  async removeMember(id: string): Promise<void> {
    const supabase = createClient()
    const { error } = await supabase.rpc('remove_family_member', { p_member_id: id })
    assertNoError(error)
  },
}

export const invitesRepo: InvitesRepo = {
  async getInvites(familyId: string): Promise<FamilyInvite[]> {
    const supabase = createClient()
    return leerTodas<FamilyInvite>(() => supabase
      .from('family_invites')
      .select('*', { count: 'exact' })
      .eq('family_id', familyId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .order('id'))
  },

  async createInvite(familyId: string, email: string): Promise<FamilyInvite> {
    const res = await fetch('/api/invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ familyId, email }),
    })
    const body = await res.json().catch(() => ({})) as { error?: string; inviteId?: string }
    if (!res.ok) fail(body.error ?? textosDelNavegador().comun.datos.errorAlInvitar)
    const supabase = createClient()
    const { data, error } = await supabase.from('family_invites').select('*').eq('id', body.inviteId).single()
    assertNoError(error)
    return data
  },

  async cancelInvite(id: string): Promise<void> {
    const supabase = createClient()
    const { error } = await supabase.from('family_invites').update({ status: 'cancelled' }).eq('id', id)
    assertNoError(error)
  },
}
