import { describe, expect, it } from 'vitest'
import { groupShopOrders, startOfDayAlgiers, type ShopOrder } from '@/lib/queries/shop-orders'

const order = (id: string, status: ShopOrder['status']): ShopOrder => ({
  id,
  status,
  total_dzd: 1200,
  shop_amount_dzd: 1000,
  delivery_address: 'Alger',
  notes: null,
  cancel_reason: null,
  created_at: '2026-12-20T10:00:00Z',
  items: [],
})

describe('commandes de la boutique', () => {
  it('range les commandes par étape', () => {
    const g = groupShopOrders([
      order('a', 'pending'),
      order('b', 'accepted'),
      order('c', 'ready'),
      order('d', 'picked_up'),
      order('e', 'delivered'),
      order('f', 'cancelled'),
    ])
    expect(g.toAccept.map((o) => o.id)).toEqual(['a'])
    expect(g.preparing.map((o) => o.id)).toEqual(['b'])
    expect(g.withDriver.map((o) => o.id)).toEqual(['c', 'd'])
    expect(g.done.map((o) => o.id)).toEqual(['f', 'e']) // terminées : plus récentes d'abord
  })

  it('calcule minuit heure d’Alger', () => {
    // 20/12 à 00:30 à Alger = 19/12 23:30 UTC → minuit du 20/12 à Alger = 19/12 23:00 UTC
    expect(startOfDayAlgiers(new Date('2026-12-19T23:30:00Z'))).toBe('2026-12-19T23:00:00.000Z')
    expect(startOfDayAlgiers(new Date('2026-12-20T15:00:00Z'))).toBe('2026-12-19T23:00:00.000Z')
  })
})
