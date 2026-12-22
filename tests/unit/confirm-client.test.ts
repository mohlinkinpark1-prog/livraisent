import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const notifyLater = vi.fn()
vi.mock('@/lib/notifications/later', () => ({ notifyLater }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
const rpc = vi.fn()
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({ auth: { getClaims: async () => ({ data: { claims: { sub: 'u1' } } }) }, rpc }),
}))

const { confirmClient } = await import('@/app/actions/confirm-client')
const { unconfirmedClients } = await import('@/lib/queries/admin')
const { orderRef, wassalliUrl, whatsappUrl } = await import('@/lib/whatsapp')

const ID = '22222222-0000-4000-8000-000000000007'

describe('confirmation des clients par WhatsApp', () => {
  beforeEach(() => {
    notifyLater.mockClear()
    rpc.mockReset()
  })

  it('écrit le lien au format international, texte encodé', () => {
    expect(whatsappUrl('0555667788', 'Bonjour à vous')).toBe('https://wa.me/213555667788?text=Bonjour%20%C3%A0%20vous')
    expect(wassalliUrl('x')).toMatch(/^https:\/\/wa\.me\/213[5-7]\d{8}\?text=x$/)
    expect(orderRef(ID)).toBe('22222222')
  })

  it('prévient le livreur de chaque commande débloquée', async () => {
    rpc.mockResolvedValue({ data: [ID, 'autre'], error: null })
    await expect(confirmClient(ID)).resolves.toEqual({})
    expect(notifyLater.mock.calls).toEqual([['client_confirmed', ID], ['client_confirmed', 'autre']])
  })

  it('refuse un identifiant invalide et montre l’erreur de la base', async () => {
    await expect(confirmClient('x')).resolves.toEqual({ error: 'Commande introuvable' })
    expect(rpc).not.toHaveBeenCalled()
    rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'Commande introuvable' } })
    await expect(confirmClient(ID)).resolves.toEqual({ error: 'Commande introuvable' })
    expect(notifyLater).not.toHaveBeenCalled()
  })

  it('regroupe les commandes à confirmer par client', () => {
    const o = (id: string, customer_id: string, needs_confirmation: boolean) => ({ id, customer_id, needs_confirmation, status: 'ready' }) as never
    expect(unconfirmedClients([o('1', 'a', true), o('2', 'b', false), o('3', 'a', true)]).map((l) => l.map((x) => x.id))).toEqual([['1', '3']])
  })
})
