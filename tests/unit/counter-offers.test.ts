import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn() }))
vi.mock('@/lib/notifications/send', () => ({ sendPushToUsers: vi.fn() }))
vi.mock('@/app/actions/counter-offers', () => ({ acceptCounterOffer: vi.fn(), declineCounterOffer: vi.fn() }))

const { applyOfferChange } = await import('@/components/orders/CounterOffers')
const { messagesFor } = await import('@/lib/notifications/order-events')
import type { CounterOffer } from '@/lib/queries/counter-offers'

const offer = (id: string, fee: number, status: CounterOffer['status'] = 'pending'): CounterOffer => ({
  id,
  order_id: 'o1',
  driver_id: `d-${id}`,
  fee_dzd: fee,
  status,
  created_at: '2026-12-21T00:00:00Z',
})

describe('contre-offres en direct', () => {
  it('ajoute une nouvelle offre, triée de la moins chère à la plus chère', () => {
    expect(applyOfferChange([offer('a', 300)], offer('b', 250)).map((o) => o.id)).toEqual(['b', 'a'])
  })
  it('remplace une offre modifiée par le livreur', () => {
    expect(applyOfferChange([offer('a', 300)], offer('a', 280))).toEqual([offer('a', 280)])
  })
  it('retire une offre refusée ou acceptée', () => {
    expect(applyOfferChange([offer('a', 300), offer('b', 250)], offer('a', 300, 'declined')).map((o) => o.id)).toEqual(['b'])
  })
})

describe('notifications du prix négocié', () => {
  const order = {
    id: 'o1',
    customer_id: 'c1',
    driver_id: 'd1',
    delivery_fee_dzd: 250,
    total_dzd: 1250,
    shop_amount_dzd: 1000,
    driver_amount_dzd: 250,
    cancel_reason: null,
    shop: { name: 'Superette', owner_id: 's1', lat: 35, lng: -1.8 },
  }
  it('prévient le client d’une contre-offre', () => {
    const [m] = messagesFor('counter_offer', order)
    expect(m.to).toEqual(['c1'])
    expect(m.payload.url).toBe('/orders/o1')
  })
  it('prévient le livreur quand le client accepte son prix', () => {
    const [m] = messagesFor('counter_accepted', order)
    expect(m.to).toEqual(['d1'])
    expect(m.payload.body).toContain('250')
  })
})
