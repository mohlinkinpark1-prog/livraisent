import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
const notifyLater = vi.fn()
vi.mock('@/lib/notifications/later', () => ({ notifyLater }))
const notifyRechargeReviewed = vi.fn()
vi.mock('@/lib/notifications/points', () => ({ notifyRechargeReviewed }))
const rpc = vi.fn()
let claims: { sub: string } | null = { sub: 'admin1' }
let profile: { role: string; is_active: boolean } | null = { role: 'admin', is_active: true }
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getClaims: async () => ({ data: claims ? { claims } : null }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: profile }) }) }) }),
    rpc,
  }),
}))

const { adminCancelOrder, adminUnlockDeliveryCode, reviewRecharge, setAccountActive, updatePricing } = await import('@/app/actions/admin')

const ORDER = '00000000-0000-4000-8000-0000000008c1'
const USER = '00000000-0000-4000-8000-000000000802'

describe('actions admin', () => {
  beforeEach(() => {
    claims = { sub: 'admin1' }
    profile = { role: 'admin', is_active: true }
    rpc.mockReset().mockResolvedValue({ data: null, error: null })
    notifyLater.mockReset()
  })

  it('un non-admin reçoit une erreur avant tout appel de fonction', async () => {
    profile = { role: 'client', is_active: true }
    expect(await setAccountActive(USER, false)).toEqual({ error: 'Réservé aux administrateurs' })
    expect(await adminCancelOrder(ORDER, 'motif')).toEqual({ error: 'Réservé aux administrateurs' })
    expect(await adminUnlockDeliveryCode(ORDER)).toEqual({ error: 'Réservé aux administrateurs' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('un admin désactivé est refusé aussi', async () => {
    profile = { role: 'admin', is_active: false }
    expect(await adminUnlockDeliveryCode(ORDER)).toEqual({ error: 'Réservé aux administrateurs' })
  })

  it('sans connexion : demande de se connecter', async () => {
    claims = null
    expect(await setAccountActive(USER, true)).toEqual({ error: 'Connectez-vous' })
  })

  it('désactive un compte', async () => {
    expect(await setAccountActive(USER, false)).toEqual({})
    expect(rpc).toHaveBeenCalledWith('admin_set_account_active', { p_profile_id: USER, p_active: false })
  })

  it('annule avec un motif nettoyé et prévient les personnes concernées', async () => {
    expect(await adminCancelOrder(ORDER, '  Boutique fermée  ')).toEqual({})
    expect(rpc).toHaveBeenCalledWith('admin_cancel_order', { p_order_id: ORDER, p_reason: 'Boutique fermée' })
    expect(notifyLater).toHaveBeenCalledWith('admin_cancelled', ORDER)
  })

  it('refuse une annulation sans motif', async () => {
    expect(await adminCancelOrder(ORDER, '  ')).toEqual({ error: 'Indiquez le motif de l’annulation' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('transmet le message de la base', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'Cette commande est déjà terminée' } })
    expect(await adminCancelOrder(ORDER, 'x')).toEqual({ error: 'Cette commande est déjà terminée' })
  })

  it('vérifie les prix avant de les envoyer', async () => {
    expect(await updatePricing({ suggestedDzd: 50, minDzd: 100, maxDzd: 3000, includedKm: 3, perKmDzd: 30 })).toEqual({
      error: 'Il faut minimum ≤ conseillé ≤ maximum',
    })
    expect(rpc).not.toHaveBeenCalled()
    expect(await updatePricing({ suggestedDzd: 250, minDzd: 150, maxDzd: 2000, includedKm: 3, perKmDzd: 30 })).toEqual({})
    expect(rpc).toHaveBeenCalledWith('admin_update_pricing', {
      p_suggested_fee_dzd: 250,
      p_min_fee_dzd: 150,
      p_max_fee_dzd: 2000,
      p_included_km: 3,
      p_per_km_dzd: 30,
    })
  })

  it('confirme une recharge et prévient la personne ; un refus demande un motif', async () => {
    const row = { user_id: USER, points: 100, status: 'approved', note: null }
    rpc.mockResolvedValue({ data: row, error: null })
    expect(await reviewRecharge(ORDER, true, '')).toEqual({})
    expect(rpc).toHaveBeenCalledWith('admin_review_recharge', { p_request_id: ORDER, p_approve: true, p_note: null })
    expect(notifyRechargeReviewed).toHaveBeenCalledWith(row)
    rpc.mockClear()
    expect(await reviewRecharge(ORDER, false, ' ')).toEqual({ error: 'Indiquez le motif du refus' })
    expect(rpc).not.toHaveBeenCalled()
  })
})
