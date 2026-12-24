import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pointsByDay, pointsCost, pointsForecast, pointsState, type MyPoints } from '@/lib/points'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
const notifyRechargeRequested = vi.fn()
vi.mock('@/lib/notifications/points', () => ({ notifyRechargeRequested }))
const rpc = vi.fn()
let claims: { sub: string } | null = { sub: 'u1' }
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({ auth: { getClaims: async () => ({ data: claims ? { claims } : null }) }, rpc }),
}))
const { cancelRecharge, requestRecharge } = await import('@/app/actions/points')

const now = new Date('2026-12-22T12:00:00Z')
const p = (extra: Partial<MyPoints>): MyPoints => ({ balance: 0, reserved: 0, trialEndsAt: '2026-12-01T00:00:00Z', canAccept: true, ...extra })

describe('calcul des points', () => {
  it('1 point par tranche entière de 100 DA, minimum 1 (même règle que la base)', () => {
    expect([50, 100, 250, 1450, 2000, 5300].map(pointsCost)).toEqual([1, 1, 2, 14, 20, 53])
  })
  it('essai : jours restants, rappel la dernière semaine', () => {
    expect(pointsState(p({ trialEndsAt: '2027-01-21T12:00:00Z' }), 'boutique', now)).toEqual({ kind: 'trial', daysLeft: 30, ending: false })
    expect(pointsState(p({ trialEndsAt: '2026-12-29T12:00:00Z' }), 'boutique', now)).toEqual({ kind: 'trial', daysLeft: 7, ending: true })
  })
  it('après l’essai : normal, bas puis vide', () => {
    expect(pointsState(p({ balance: 100, reserved: 20 }), 'boutique', now)).toEqual({ kind: 'ok', available: 80 })
    expect(pointsState(p({ balance: 50, reserved: 20 }), 'boutique', now)).toEqual({ kind: 'low', available: 30 })
    expect(pointsState(p({ balance: 20, reserved: 20, canAccept: false }), 'boutique', now)).toEqual({ kind: 'empty', available: 0 })
    expect(pointsState(p({ balance: 30 }), 'livreur', now)).toEqual({ kind: 'ok', available: 30 })
  })
})

describe('demande de recharge', () => {
  beforeEach(() => {
    claims = { sub: 'u1' }
    rpc.mockReset().mockResolvedValue({ data: null, error: null })
    notifyRechargeRequested.mockReset()
  })
  it('envoie la demande et prévient l’admin', async () => {
    expect(await requestRecharge({ amountDzd: 1000, method: 'baridimob', reference: ' TX-1 ' })).toEqual({})
    expect(rpc).toHaveBeenCalledWith('request_recharge', { p_amount_dzd: 1000, p_method: 'baridimob', p_reference: 'TX-1' })
    expect(notifyRechargeRequested).toHaveBeenCalledWith(1000)
  })
  it('BaridiMob sans référence : refusé sans toucher la base', async () => {
    expect(await requestRecharge({ amountDzd: 1000, method: 'baridimob', reference: ' ' })).toEqual({ error: 'Indiquez la référence de votre paiement BaridiMob' })
    expect(await requestRecharge({ amountDzd: 1000, method: 'carte', reference: 'x' })).toEqual({ error: 'Choisissez un moyen de paiement' })
    expect(rpc).not.toHaveBeenCalled()
  })
  it('transmet le refus de la base sans prévenir l’admin', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'Vous avez déjà une demande en attente' } })
    expect(await requestRecharge({ amountDzd: 1000, method: 'especes', reference: '' })).toEqual({ error: 'Vous avez déjà une demande en attente' })
    expect(notifyRechargeRequested).not.toHaveBeenCalled()
  })
  it('sans connexion', async () => {
    claims = null
    expect(await cancelRecharge()).toEqual({ error: 'Connectez-vous' })
  })
})

describe('rythme des points', () => {
  const use = (created_at: string, cost: number) => ({ created_at, cost })
  it('range les commandes par jour d’Alger, aujourd’hui en dernier', () => {
    // 23 h 30 UTC le 21 = 0 h 30 le 22 à Alger
    const days = pointsByDay([use('2026-12-21T23:30:00Z', 2), use('2026-12-22T09:00:00Z', 3), use('2026-12-10T09:00:00Z', 9)], now)
    expect(days).toHaveLength(7)
    expect(days[0].day).toBe('2026-12-16')
    expect(days[6]).toEqual({ day: '2026-12-22', points: 5 })
    expect(days.slice(0, 6).every((d) => d.points === 0)).toBe(true)
  })
  it('estime ce que le solde permet, sans promettre avec trop peu de commandes', () => {
    const uses = Array.from({ length: 21 }, () => use('2026-12-20T09:00:00Z', 2)) // 42 points en 7 jours
    expect(pointsForecast(28, uses)).toEqual({ orders: 14, days: 4 })
    expect(pointsForecast(28, uses.slice(0, 2))).toBeNull()
    expect(pointsForecast(0, uses)).toBeNull()
  })
})
