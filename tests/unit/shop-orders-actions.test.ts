import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const notifyLater = vi.fn()
vi.mock('@/lib/notifications/later', () => ({ notifyLater }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
const rpc = vi.fn()
let claims: { sub: string } | null = { sub: 'u1' }
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getClaims: async () => ({ data: claims ? { claims } : null }) },
    rpc,
  }),
}))

const { acceptOrder, markOrderReady, rejectOrder } = await import('@/app/actions/shop-orders')
const ID = '00000000-0000-4000-8000-0000000003c1'

describe('actions commandes boutique', () => {
  beforeEach(() => {
    claims = { sub: 'u1' }
    rpc.mockReset().mockResolvedValue({ data: { id: ID }, error: null })
    notifyLater.mockClear()
  })

  it('appelle la bonne fonction Postgres pour chaque action', async () => {
    await expect(acceptOrder(ID)).resolves.toEqual({})
    await expect(markOrderReady(ID)).resolves.toEqual({})
    await expect(rejectOrder(ID, '  Rupture de lait ')).resolves.toEqual({})
    expect(rpc.mock.calls).toEqual([
      ['shop_accept_order', { p_order_id: ID }],
      ['shop_mark_ready', { p_order_id: ID }],
      ['shop_reject_order', { p_order_id: ID, p_reason: 'Rupture de lait' }],
    ])
    expect(notifyLater.mock.calls).toEqual([
      ['accepted', ID],
      ['ready', ID],
      ['rejected', ID],
    ])
  })

  it('exige un motif de refus, sans toucher la base', async () => {
    await expect(rejectOrder(ID, '   ')).resolves.toEqual({ error: 'Indiquez le motif du refus' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('refuse un identifiant invalide ou un visiteur non connecté', async () => {
    await expect(acceptOrder('abc')).resolves.toEqual({ error: 'Commande introuvable' })
    claims = null
    await expect(acceptOrder(ID)).resolves.toEqual({ error: 'Connectez-vous' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('relaie les messages français de la base et masque les autres', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Cette commande ne peut plus être acceptée' } })
    await expect(acceptOrder(ID)).resolves.toEqual({ error: 'Cette commande ne peut plus être acceptée' })
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'permission denied' } })
    await expect(acceptOrder(ID)).resolves.toEqual({ error: 'Action impossible pour le moment, réessayez' })
    expect(notifyLater).not.toHaveBeenCalled()
  })
})
