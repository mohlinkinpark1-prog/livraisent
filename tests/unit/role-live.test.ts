import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ createBrowserClient: vi.fn() }))
const { alertFor } = await import('@/components/live/RoleLive')

describe('alertes en direct', () => {
  it('boutique : alerte à chaque nouvelle commande', () => {
    expect(alertFor('boutique', 'INSERT', { status: 'pending' })?.href).toBe('/boutique/orders')
    expect(alertFor('boutique', 'UPDATE', { status: 'assigned' })).toBeNull()
  })

  it('livreur : alerte quand une course devient prête et libre', () => {
    expect(alertFor('livreur', 'UPDATE', { status: 'ready', driver_id: null }, { status: 'accepted' })?.href).toBe('/livreur/offers')
    expect(alertFor('livreur', 'UPDATE', { status: 'ready', driver_id: 'd1' }, { status: 'ready' })).toBeNull()
  })

  it('client : pas d’alerte (la page se met à jour seule)', () => {
    expect(alertFor('client', 'UPDATE', { status: 'accepted' })).toBeNull()
  })
})
