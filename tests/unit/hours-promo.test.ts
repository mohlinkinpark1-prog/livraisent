import { describe, expect, it } from 'vitest'
import { isValidHours, nextOpening, openingLabel, withinHours, type OpeningHours } from '@/lib/shop/hours'
import { discountPct, effectivePrice, promoActive } from '@/lib/shop/promo'

const D = { open: '08:00', close: '20:00' }
// dimanche fermé, lundi–vendredi 8–20 h, samedi 18:00–02:00
const hours: OpeningHours = [null, D, D, D, D, D, { open: '18:00', close: '02:00' }]
const at = (iso: string) => new Date(iso)
const t = (k: string, v?: Record<string, string | number>) => k.replace(/\{(\w+)\}/g, (_, n) => String(v?.[n]))

describe('heures d’ouverture', () => {
  it('ouvert ou fermé selon l’heure d’Alger', () => {
    expect(withinHours(null, at('2026-12-21T03:00:00Z'))).toBe(true)
    expect(withinHours(hours, at('2026-12-21T08:30:00Z'))).toBe(true) // lundi 9 h 30
    expect(withinHours(hours, at('2026-12-21T19:00:00Z'))).toBe(false) // lundi 20 h
    expect(withinHours(hours, at('2026-12-20T00:30:00Z'))).toBe(true) // dimanche 1 h 30, créneau du samedi
    expect(withinHours(hours, at('2026-12-20T09:00:00Z'))).toBe(false) // dimanche 10 h
  })

  it('prochaine ouverture', () => {
    expect(nextOpening(hours, at('2026-12-21T05:00:00Z'))).toEqual({ inDays: 0, dow: 1, time: '08:00' }) // lundi 6 h
    expect(openingLabel(hours, at('2026-12-21T19:30:00Z'), t)).toBe('Ouvre demain à 08:00')
    expect(openingLabel(hours, at('2026-12-20T09:00:00Z'), t)).toBe('Ouvre demain à 08:00') // dimanche → lundi
    expect(openingLabel([null, null, null, null, null, null, null], at('2026-12-20T09:00:00Z'), t)).toBeNull()
  })

  it('valide le format', () => {
    expect(isValidHours(hours)).toBe(true)
    expect(isValidHours([D])).toBe(false)
    expect(isValidHours([{ open: '8h', close: '20:00' }, null, null, null, null, null, null])).toBe(false)
  })
})

describe('promotions', () => {
  const now = at('2026-12-21T12:00:00Z')
  it('prix promo tant que la promo court', () => {
    expect(effectivePrice({ price_dzd: 600, promo_price_dzd: 500, promo_ends_at: '2026-12-22T00:00:00Z' }, now)).toBe(500)
    expect(effectivePrice({ price_dzd: 600, promo_price_dzd: 500, promo_ends_at: '2026-12-20T00:00:00Z' }, now)).toBe(600)
    expect(promoActive({ price_dzd: 600, promo_price_dzd: 700 }, now)).toBe(false)
    expect(discountPct({ price_dzd: 600, promo_price_dzd: 500 })).toBe(17)
  })
})
