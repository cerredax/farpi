import { createClient } from '../supabase/client'
import { assertNoError } from './shared'
import type { LegalRepo } from '../repos/types'

/**
 * La aceptación de los Términos de servicio (28-12-2026). Se lee de `terms_acceptances`, donde cada cuenta solo
 * ve las suyas, y se escribe por la RPC `accept_terms`, que pone la cuenta y la hora del servidor.
 */
export const legalRepo: LegalRepo = {
  async terminosAceptados(version: string): Promise<boolean> {
    const { data, error } = await createClient()
      .from('terms_acceptances')
      .select('version')
      .eq('version', version)
      .limit(1)
    assertNoError(error)
    return (data?.length ?? 0) > 0
  },

  async aceptarTerminos(version: string): Promise<void> {
    const { error } = await createClient().rpc('accept_terms', { p_version: version, p_via: 'pantalla' })
    assertNoError(error)
  },
}
