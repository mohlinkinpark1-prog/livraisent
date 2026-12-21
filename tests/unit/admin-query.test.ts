import { describe, expect, it, vi } from 'vitest'
import { getAdminDrivers, getPendingDriverReviews } from '@/lib/queries/admin'

/** driver_profiles a deux liens vers profiles (id et verified_by) : l'embed doit nommer le bon. */
function fakeClient() {
  const select = vi.fn()
  const chain = { select, eq: () => chain, order: async () => ({ data: [], error: null }) }
  select.mockReturnValue(chain)
  return { client: { from: () => chain } as never, select }
}

describe('requêtes admin sur les livreurs', () => {
  it('la liste des livreurs passe par driver_profiles_id_fkey', async () => {
    const { client, select } = fakeClient()
    await getAdminDrivers(client)
    expect(select.mock.calls[0][0]).toContain('profiles!driver_profiles_id_fkey(')
  })
  it('les livreurs à vérifier aussi', async () => {
    const { client, select } = fakeClient()
    await getPendingDriverReviews(client)
    expect(select.mock.calls[0][0]).toContain('profiles!driver_profiles_id_fkey(')
  })
})
