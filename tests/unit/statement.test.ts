import { describe, expect, it } from 'vitest'
import { itemsLabel, monthRange, parseMonth, shiftMonth, summarize, type StatementOrder } from '@/lib/shop/statement'

describe('relevé de la boutique', () => {
  // 31 décembre 23 h 30 UTC : déjà janvier à Alger
  const newYear = new Date('2026-12-31T23:30:00Z')

  it('choisit le mois à l’heure d’Alger et refuse les mois à venir ou mal écrits', () => {
    expect(parseMonth(undefined, newYear)).toBe('2027-01')
    expect(parseMonth('2026-11', newYear)).toBe('2026-11')
    for (const bad of ['2027-02', '2026-13', '2026-1', 'x']) expect(parseMonth(bad, newYear)).toBe('2027-01')
  })

  it('va de minuit à minuit, heure d’Alger, et change d’année', () => {
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
    expect(monthRange('2026-12')).toEqual({ from: '2026-11-30T23:00:00.000Z', to: '2026-12-31T23:00:00.000Z' })
  })

  it('sépare l’argent reçu de celui encore chez les livreurs', () => {
    const order = (shop_amount_dzd: number, shop_paid_at: string | null): StatementOrder => ({
      id: 'x', delivered_at: '2026-12-01T10:00:00Z', shop_amount_dzd, shop_paid_at, items: [{ product_name: 'Pain', quantity: 2 }, { product_name: 'Lait', quantity: 1 }],
    })
    expect(summarize([order(500, '2026-12-02T10:00:00Z'), order(300, null)])).toEqual({ orders: 2, salesDzd: 800, receivedDzd: 500, dueDzd: 300 })
    expect(itemsLabel(order(1, null))).toBe('2 × Pain, 1 × Lait')
  })
})
