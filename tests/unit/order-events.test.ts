import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn() }))
vi.mock('@/lib/notifications/send', () => ({ sendPushToUsers: vi.fn() }))

const { messagesFor } = await import('@/lib/notifications/order-events')

const order = {
  id: 'o1',
  customer_id: 'client',
  total_dzd: 1200,
  shop_amount_dzd: 1000,
  driver_amount_dzd: 200,
  cancel_reason: null,
  shop: { name: 'Superette Malik', owner_id: 'owner', lat: 36.75, lng: 3.05 },
}

describe('qui est prévenu à chaque étape', () => {
  it('commande créée → la boutique', () => {
    const [m] = messagesFor('created', order)
    expect(m.to).toEqual(['owner'])
    expect(m.payload.url).toBe('/boutique/orders')
  })

  it('acceptée → le client', () => {
    expect(messagesFor('accepted', order).map((m) => m.to)).toEqual([['client']])
  })

  it('refusée → le client, avec le motif', () => {
    const [m] = messagesFor('rejected', { ...order, cancel_reason: 'Rupture de lait' })
    expect(m.to).toEqual(['client'])
    expect(m.payload.body).toBe('Motif : Rupture de lait')
  })

  it('course rendue, impossible ou annulée par le client → les bonnes personnes', () => {
    expect(messagesFor('released', order).map((m) => m.to)).toEqual([['client'], ['owner']])
    const failed = messagesFor('failed', { ...order, cancel_reason: 'Client absent' })
    expect(failed.map((m) => m.to)).toEqual([['client'], ['owner']])
    expect(failed[0].payload.body).toBe('Motif : Client absent')
    expect(messagesFor('client_cancelled', order).map((m) => m.to)).toEqual([['owner']])
  })

  it('prête → les livreurs en ligne proches', () => {
    const [m] = messagesFor('ready', order, ['d1', 'd2'])
    expect(m.to).toEqual(['d1', 'd2'])
    expect(m.payload.url).toBe('/livreur/offers')
  })

  it('assignée et livrée → le client et la boutique', () => {
    expect(messagesFor('assigned', order).map((m) => m.to)).toEqual([['client'], ['owner']])
    const delivered = messagesFor('delivered', order)
    expect(delivered.map((m) => m.to)).toEqual([['client'], ['owner']])
    expect(delivered[1].payload.body).toMatch(/1[\s ]000/)
    expect(delivered[0].payload.url).toBe('/orders/o1')
  })
})
