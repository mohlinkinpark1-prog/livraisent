import { describe, expect, it } from 'vitest'
import { summarizeDashboard, type DashOrder } from '@/lib/admin/dashboard'
import { buildReorderCart } from '@/lib/orders/reorder'
import { summarizeShopStats } from '@/lib/shop/stats'

const now = new Date('2026-12-21T13:00:00Z')

describe('recommander', () => {
  it('reprend les produits au prix du jour et liste les indisponibles', () => {
    const { cart, missing } = buildReorderCart(
      { id: 's1', name: 'Épicerie' },
      [
        { product_id: 'p1', product_name: 'Pain', quantity: 2 },
        { product_id: 'p2', product_name: 'Lait', quantity: 1 },
        { product_id: null, product_name: 'Ancien produit', quantity: 1 },
      ],
      [
        { id: 'p1', name: 'Pain', price_dzd: 30, is_available: true },
        { id: 'p2', name: 'Lait', price_dzd: 120, is_available: false },
      ],
    )
    expect(cart).toEqual({ shopId: 's1', shopName: 'Épicerie', lines: [{ productId: 'p1', shopId: 's1', name: 'Pain', priceDzd: 30, quantity: 2 }] })
    expect(missing).toEqual(['Lait', 'Ancien produit'])
  })

  it('pas de panier si plus rien n’est en vente', () => {
    expect(buildReorderCart({ id: 's', name: 'S' }, [{ product_id: 'x', product_name: 'X', quantity: 1 }], []).cart).toBeNull()
  })
})

describe('statistiques boutique', () => {
  it('compte les ventes livrées et les meilleurs produits', () => {
    const s = summarizeShopStats(
      [
        { status: 'delivered', created_at: '2026-12-21T09:00:00Z', shop_amount_dzd: 500, items: [{ product_name: 'Pain', quantity: 5, line_total_dzd: 150 }, { product_name: 'Lait', quantity: 1, line_total_dzd: 350 }] },
        { status: 'delivered', created_at: '2026-12-19T09:00:00Z', shop_amount_dzd: 300, items: [{ product_name: 'Lait', quantity: 2, line_total_dzd: 300 }] },
        { status: 'cancelled', created_at: '2026-12-21T10:00:00Z', shop_amount_dzd: 999, items: [{ product_name: 'Pain', quantity: 9, line_total_dzd: 270 }] },
      ],
      now,
    )
    expect(s.today).toMatchObject({ orders: 1, salesDzd: 500 })
    expect(s.month).toEqual({ orders: 2, salesDzd: 800, cancelled: 1, averageDzd: 400 })
    expect(s.topProducts.map((p) => [p.name, p.quantity])).toEqual([['Pain', 5], ['Lait', 3]])
  })
})

describe('tableau de bord admin', () => {
  const o = (status: string, created_at: string, extra: Partial<DashOrder> = {}): DashOrder => ({
    status, kind: 'shop', created_at, total_dzd: 1000, platform_amount_dzd: 50, shop_id: 's1', driver_id: 'd1', shop: { name: 'Épicerie' }, ...extra,
  })
  it('résume la plateforme', () => {
    const d = summarizeDashboard(
      [
        o('delivered', '2026-12-21T07:30:00Z'), // 8 h 30 à Alger
        o('delivered', '2026-12-20T07:10:00Z', { driver_id: 'd2' }),
        o('cancelled', '2026-12-21T11:00:00Z', { kind: 'errand', shop_id: null, shop: null, driver_id: null }),
        o('ready', '2026-12-21T12:00:00Z'),
      ],
      3,
      now,
    )
    expect(d.month).toMatchObject({ created: 4, delivered: 2, cancelled: 1, volumeDzd: 2000, platformDzd: 100, activeDrivers: 2, newUsers: 3, errandShare: 0.25 })
    expect(d.days).toHaveLength(14)
    expect(d.days[13]).toMatchObject({ created: 3, delivered: 1, cancelled: 1 })
    expect(d.byHour[8]).toBe(2)
    expect(d.topShops).toEqual([{ name: 'Épicerie', delivered: 2, volumeDzd: 2000 }])
  })
})
