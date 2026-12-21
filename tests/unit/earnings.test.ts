import { describe, expect, it } from 'vitest'
import { earningOf, earningsSince, summarizeEarnings, type EarningRow } from '@/lib/driver/earnings'

const row = (delivered_at: string, driver_amount_dzd: number, purchase_amount_dzd: number | null = null): EarningRow => ({
  delivered_at,
  driver_amount_dzd,
  purchase_amount_dzd,
})

// Lundi 21 décembre 2026, 14:30 à Alger
const now = new Date('2026-12-21T13:30:00Z')

describe('gains du livreur', () => {
  it('retire les achats remboursés', () => {
    expect(earningOf(row('2026-12-21T10:00:00Z', 2300, 2000))).toBe(300)
    expect(earningOf({ driver_amount_dzd: 250 })).toBe(250)
  })

  it('charge depuis le lundi trois semaines avant', () => {
    // lundi 30 novembre minuit à Alger = 29 novembre 23:00 UTC
    expect(earningsSince(now)).toBe('2026-11-29T23:00:00.000Z')
  })

  it('compte par jour et par semaine en heure d’Alger', () => {
    const s = summarizeEarnings(
      [
        row('2026-12-21T08:00:00Z', 300),
        row('2026-12-20T23:30:00Z', 200), // 00:30 le 21 à Alger : aujourd'hui
        row('2026-12-20T22:30:00Z', 150), // 23:30 le 20 à Alger : dimanche, semaine passée
        row('2026-12-15T12:00:00Z', 1400, 1000),
        row('2026-11-25T12:00:00Z', 999), // trop ancien
      ],
      now,
    )
    expect(s.today).toMatchObject({ earnedDzd: 500, delivered: 2 })
    expect(s.week).toMatchObject({ earnedDzd: 500, delivered: 2, start: '2026-12-20T23:00:00.000Z' })
    expect(s.days).toHaveLength(7)
    expect(s.days[5]).toMatchObject({ earnedDzd: 150, delivered: 1 })
    expect(s.days[0]).toMatchObject({ earnedDzd: 400, delivered: 1, start: '2026-12-14T23:00:00.000Z' })
    expect(s.weeks.map((w) => w.earnedDzd)).toEqual([0, 0, 550, 500])
  })
})
