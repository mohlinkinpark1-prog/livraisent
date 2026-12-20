import { describe, expect, it } from 'vitest'
import { accuracyToStore, formatAccuracy, isApproximate } from '@/lib/geo/accuracy'

describe('précision de la position', () => {
  it('approximative au-delà de 1 km, sinon non (ou inconnue)', () => {
    expect(isApproximate(25)).toBe(false)
    expect(isApproximate(1000)).toBe(false)
    expect(isApproximate(1001)).toBe(true)
    expect(isApproximate(null)).toBe(false)
    expect(isApproximate(undefined)).toBe(false)
  })
  it('formate en m ou km', () => {
    expect(formatAccuracy(350)).toBe('à 350 m près')
    expect(formatAccuracy(42_300)).toBe('à 42 km près')
  })
  it('arrondit pour la base', () => {
    expect(accuracyToStore(12.6)).toBe(13)
    expect(accuracyToStore(undefined)).toBeNull()
    expect(accuracyToStore(Number.NaN)).toBeNull()
  })
})
