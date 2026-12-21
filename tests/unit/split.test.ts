import { describe, expect, it } from 'vitest'
import { computeSplit } from '@/lib/orders/split'

describe('computeSplit', () => {
  it('sans commission : la boutique garde le sous-total, le livreur les frais', () => {
    expect(computeSplit(1000, 200, 0)).toEqual({ shopDzd: 1000, driverDzd: 200, platformDzd: 0, totalDzd: 1200 })
  })
  it('avec 5 % de commission sur le sous-total', () => {
    expect(computeSplit(1000, 200, 5)).toEqual({ shopDzd: 950, driverDzd: 200, platformDzd: 50, totalDzd: 1200 })
  })
  it('arrondit au dinar comme la base (round) et la somme reste exacte', () => {
    expect(computeSplit(120, 200, 5)).toEqual({ shopDzd: 114, driverDzd: 200, platformDzd: 6, totalDzd: 320 })
    for (const [sub, fee, pct] of [[333, 150, 7], [1, 0, 50], [999, 200, 12.5]]) {
      const s = computeSplit(sub, fee, pct)
      expect(s.shopDzd + s.driverDzd + s.platformDzd).toBe(s.totalDzd)
    }
  })
  it('refuse des montants non entiers ou négatifs', () => {
    expect(() => computeSplit(10.5, 200, 0)).toThrow()
    expect(() => computeSplit(100, -1, 0)).toThrow()
    expect(() => computeSplit(100, 200, 101)).toThrow()
  })
})
