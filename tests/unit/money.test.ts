import { describe, expect, it } from 'vitest'
import { formatDzd } from '@/lib/money'

// Intl insère une espace insécable (U+00A0 ou U+202F) comme séparateur de milliers.
const normalize = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ')

describe('formatDzd', () => {
  it('affiche les dinars avec séparateur de milliers et DA', () => {
    expect(normalize(formatDzd(1500))).toBe('1 500 DA')
  })
  it("n'affiche jamais de décimales", () => {
    expect(normalize(formatDzd(200))).toBe('200 DA')
    expect(formatDzd(0)).toMatch(/^0\sDA$/)
  })
  it('refuse un montant non entier', () => {
    expect(() => formatDzd(12.5)).toThrow()
  })
})
