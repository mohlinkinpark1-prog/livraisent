import { beforeEach, describe, expect, it, vi } from 'vitest'
import { suggestedFee } from '@/lib/orders/fee'

vi.mock('server-only', () => ({}))
const fetchOrsRoute = vi.fn()
vi.mock('@/lib/geo/ors', () => ({ fetchOrsRoute }))
let claims: { sub: string } | null = { sub: 'u1' }
const SHOP = '00000000-0000-4000-8000-0000000002a1'
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getClaims: async () => ({ data: claims ? { claims } : null }) },
    from: () => ({ select: () => ({ in: async () => ({ data: [{ id: SHOP, lat: 36.47, lng: 2.83 }] }) }) }),
  }),
}))
const { deliveryDistances } = await import('@/lib/orders/delivery-distance')

const range = { suggestedDzd: 200, minDzd: 100, maxDzd: 3000, includedKm: 3, perKmDzd: 30 }

describe('prix conseillé selon la distance', () => {
  it.each([
    [null, 200],
    [0.4, 200],
    [3, 200],
    [3.4, 210],
    [5, 260],
    [10, 410],
    [500, 3000],
  ])('%s km → %i DA', (km, fee) => expect(suggestedFee(range, km)).toBe(fee))

  it('sans réglage de distance, garde le prix unique', () => {
    expect(suggestedFee({ suggestedDzd: 250, minDzd: 100, maxDzd: 3000 }, 12)).toBe(250)
  })
})

describe('distance de livraison', () => {
  const to = { lat: 36.48, lng: 2.83 } // 1,11 km en ligne droite
  beforeEach(() => {
    claims = { sub: 'u1' }
    fetchOrsRoute.mockReset().mockResolvedValue({ distanceMeters: 4200 })
  })

  it('suit la route, dans l’ordre des départs ; boutique inconnue = null', async () => {
    const other = '00000000-0000-4000-8000-0000000002a9'
    expect(await deliveryDistances([SHOP, other, { lat: 36.4, lng: 2.8 }], to)).toEqual([4.2, null, 4.2])
  })

  it('estime sans itinéraire, et n’appelle pas le service pour un visiteur', async () => {
    fetchOrsRoute.mockResolvedValue(null)
    expect((await deliveryDistances([SHOP], to))[0]).toBeCloseTo(1.45, 1)
    fetchOrsRoute.mockClear()
    claims = null
    expect((await deliveryDistances([SHOP], to))[0]).toBeCloseTo(1.45, 1)
    expect(fetchOrsRoute).not.toHaveBeenCalled()
  })
})
