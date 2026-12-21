import { describe, expect, it } from 'vitest'
import { needsPurchase, receiptPath } from '@/lib/errand/purchase'

describe('achats des livraisons libres', () => {
  it('range le ticket sous l’id de la commande', () => {
    expect(receiptPath('abc')).toBe('abc/ticket')
  })
  it('demande les achats tant que le montant du ticket manque', () => {
    expect(needsPurchase({ purchase_budget_dzd: 1500, purchase_amount_dzd: null })).toBe(true)
    expect(needsPurchase({ purchase_budget_dzd: 1500, purchase_amount_dzd: 900 })).toBe(false)
    expect(needsPurchase({ purchase_budget_dzd: null })).toBe(false)
  })
})
