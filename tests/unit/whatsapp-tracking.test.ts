import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const sendText = vi.fn()
vi.mock('@/lib/whatsapp-send', () => ({ sendText }))
const { sendTracking, trackingText, trackOnWhatsapp } = await import('@/lib/whatsapp-tracking')

const rows: Record<string, unknown[]> = {}
const eq = vi.fn()
const read = (table: string) => {
  const q: Record<string, unknown> = { then: (ok: (r: unknown) => unknown) => ok({ data: rows[table] ?? [], error: null }) }
  for (const k of ['select', 'gte', 'limit', 'or']) q[k] = () => q
  q.eq = (...a: unknown[]) => (eq(...a), q)
  return q
}
const admin = { from: read } as never
const order = {
  id: '2222abcd-0000-4000-8000-000000000000',
  kind: 'shop' as const,
  total_dzd: 1200,
  cancel_reason: null,
  shop: { name: 'Superette Malik' },
  needs_confirmation: false,
  customer: { phone: '0555667788' },
}

describe('suivi de commande sur WhatsApp', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('WHATSAPP_ACCESS_TOKEN', 'jeton')
    sendText.mockResolvedValue('wamid.r')
    rows.whatsapp_messages = [{ id: 'wamid.1', body: 'je veux suivre ma commande n° 2222abcd' }]
    rows.orders = [{ ...order, status: 'accepted' }]
  })

  it('envoie acceptée, en route et livrée, pas les autres étapes', async () => {
    for (const e of ['accepted', 'ready', 'assigned', 'picked_up', 'delivered', 'client_confirmed'] as const) await trackOnWhatsapp(admin, e, order)
    expect(sendText.mock.calls.map(([to]) => to)).toEqual(Array(3).fill('213555667788'))
    expect(sendText.mock.calls[0][1]).toMatch(/2222abcd \(Superette Malik\)\nAcceptée/)
    expect(sendText.mock.calls[1][1]).toMatch(/En route/)
    expect(sendText.mock.calls[2][1]).toMatch(/Livrée/)
  })

  it('livraison libre : prévient quand un livreur la prend', async () => {
    await trackOnWhatsapp(admin, 'assigned', { ...order, kind: 'errand', shop: null })
    expect(sendText.mock.calls[0][1]).toMatch(/Un livreur s’en occupe/)
  })

  it('dit le motif d’une annulation', () => {
    expect(trackingText('cancelled', { ...order, cancel_reason: 'Rupture de lait' })).toContain('Annulée.\nMotif : Rupture de lait')
  })

  it('n’écrit pas à qui ne nous a pas écrit, ni à un client pas confirmé', async () => {
    await trackOnWhatsapp(admin, 'accepted', { ...order, needs_confirmation: true })
    await trackOnWhatsapp(admin, 'accepted', { ...order, customer: { phone: null } })
    rows.whatsapp_messages = []
    await trackOnWhatsapp(admin, 'accepted', order)
    expect(sendText).not.toHaveBeenCalled()
  })

  it('répond avec l’étape en cours, seulement au numéro du client', async () => {
    expect(await sendTracking(admin, '213555667788', ['2222abcd'])).toBe(true)
    expect(eq).toHaveBeenCalledWith('customer.phone', '0555667788')
    expect(sendText.mock.calls[0][1]).toMatch(/Acceptée/)
  })

  it('laisse l’admin aider sans commande, après trop de demandes ou si l’envoi échoue', async () => {
    rows.orders = []
    expect(await sendTracking(admin, '213555667788', ['2222abcd'])).toBe(false)
    rows.orders = [{ ...order, status: 'accepted' }]
    rows.whatsapp_messages = Array(11).fill({ body: 'je veux suivre ma commande n° 2222abcd' })
    expect(await sendTracking(admin, '213555667788', ['2222abcd'])).toBe(false)
    expect(sendText).not.toHaveBeenCalled()
    rows.whatsapp_messages = []
    sendText.mockResolvedValue(null)
    expect(await sendTracking(admin, '213555667788', ['2222abcd'])).toBe(false)
  })
})
