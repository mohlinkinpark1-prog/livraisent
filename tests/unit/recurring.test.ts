import { beforeEach, describe, expect, it, vi } from 'vitest'

const { rpc, push, notify, remove } = vi.hoisted(() => ({ rpc: vi.fn(), push: vi.fn(), notify: vi.fn(), remove: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createServerSupabase: async () => ({ rpc }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc, storage: { from: (b: string) => ({ remove: (p: string[]) => remove(b, p) }) } }) }))
vi.mock('@/lib/notifications/send', () => ({ sendPushToUsers: push }))
vi.mock('@/lib/notifications/order-events', () => ({ notifyOrderEvent: notify }))

import { repeatOrder } from '@/app/actions/recurring'
import { POST as announce } from '@/app/api/cron/commandes-repetees/route'
import { POST as purge } from '@/app/api/cron/photos/route'

const ID = '22222222-0000-4000-8000-000000000001'

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test')
})

describe('répéter une commande', () => {
  it('envoie les jours et l’heure à la base', async () => {
    rpc.mockResolvedValue({ error: null })
    expect(await repeatOrder(ID, { days: [1, 7], time: '07:00' })).toEqual({})
    expect(rpc).toHaveBeenCalledWith('repeat_order', { p_order_id: ID, p_days: [1, 7], p_time: '07:00' })
  })

  it('refuse sans jour ou sans heure, avant la base', async () => {
    expect(await repeatOrder(ID, { days: [], time: '07:00' })).toEqual({ error: 'Choisissez au moins un jour' })
    expect(await repeatOrder(ID, { days: [1], time: '' })).toEqual({ error: 'Choisissez l’heure' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('montre l’erreur de la base seulement si elle est écrite pour le client', async () => {
    rpc.mockResolvedValueOnce({ error: { code: 'P0001', message: 'Commande introuvable' } })
    expect(await repeatOrder(ID, { days: [1], time: '07:00' })).toEqual({ error: 'Commande introuvable' })
    rpc.mockResolvedValueOnce({ error: { code: '42501', message: 'permission denied' } })
    expect((await repeatOrder(ID, { days: [1], time: '07:00' })).error).not.toContain('permission')
  })
})

describe('annonces des commandes répétées', () => {
  it('prévient la boutique et le client quand elle part, le client seul quand elle ne part pas', async () => {
    rpc.mockResolvedValue({
      data: [
        { customer_id: 'c1', order_id: 'o1', error: null, paused: false },
        { customer_id: 'c2', order_id: null, error: 'La boutique est fermée', paused: true },
      ],
      error: null,
    })
    expect(await (await announce()).json()).toEqual({ sent: 2 })
    expect(notify.mock.calls).toEqual([['created', 'o1']])
    expect(push).toHaveBeenCalledWith(['c1'], expect.objectContaining({ url: '/orders/o1' }))
    expect(push).toHaveBeenCalledWith(['c2'], expect.objectContaining({ title: 'Commande répétée arrêtée', body: 'La boutique est fermée' }))
  })
})

describe('ménage des photos', () => {
  it('efface par dossier, et continue si l’un échoue', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    rpc.mockResolvedValue({ data: [{ bucket: 'door-photos', path: 'a' }, { bucket: 'delivery-photos', path: 'b' }, { bucket: 'delivery-photos', path: 'c' }], error: null })
    remove.mockImplementation(async (b: string) => ({ error: b === 'door-photos' ? { message: 'x' } : null }))
    expect(await (await purge()).json()).toEqual({ removed: 2 })
    expect(remove).toHaveBeenCalledWith('delivery-photos', ['b', 'c'])
  })
})
