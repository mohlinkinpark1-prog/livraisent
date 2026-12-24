import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('server-only', () => ({}))
const notifyOrderEvent = vi.fn()
vi.mock('@/lib/notifications/send', () => ({ sendPushToUsers: vi.fn() }))
const rpc = vi.fn()
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc }) }))
vi.mock('@/lib/notifications/order-events', async (orig) => ({
  ...(await orig<typeof import('@/lib/notifications/order-events')>()),
  notifyOrderEvent,
}))

const { totalEarned } = await import('@/lib/queries/history')
const { HistoryList } = await import('@/components/history/HistoryList')
const { getDriverRanking } = await import('@/lib/queries/ranking')
const { messagesFor } = await import('@/lib/notifications/order-events')
const { POST } = await import('@/app/api/cron/order-timeouts/route')

const entry = (id: string, status: 'delivered' | 'cancelled', amount: number) => ({
  id,
  status,
  kind: 'shop' as const,
  total_dzd: 1000 + amount,
  driver_amount_dzd: amount,
  delivery_address: 'Ghazaouet',
  pickup_address: null,
  item_description: null,
  created_at: '2026-12-21T09:00:00Z',
  delivered_at: null,
  shop: { name: 'Boulangerie' },
})

describe('historique', () => {
  it('additionne seulement les courses livrées', () => {
    expect(totalEarned([entry('a', 'delivered', 200), entry('b', 'cancelled', 300), entry('c', 'delivered', 250)])).toBe(450)
  })
  it('liste les commandes avec un lien vers chacune', () => {
    render(<HistoryList entries={[entry('a', 'delivered', 200)]} hrefFor={(e) => `/orders/${e.id}`} amount="total" />)
    expect(screen.getByRole('link').getAttribute('href')).toBe('/orders/a')
    expect(screen.getByText('Boulangerie')).toBeTruthy()
    expect(screen.getByText('Livrée')).toBeTruthy()
  })
})

describe('classement', () => {
  it('convertit la moyenne en nombre', async () => {
    const r = vi.fn().mockResolvedValue({ data: [{ rank: 1, id: 'd1', first_name: 'Karim', vehicle_type: 'moto', rating_avg: '4.5', rating_count: 2, deliveries_count: 3 }] })
    const list = await getDriverRanking({ rpc: r } as never)
    expect(r).toHaveBeenCalledWith('get_driver_ranking', { p_limit: 50 })
    expect(list[0].rating_avg).toBe(4.5)
  })
})

describe('courses non prises', () => {
  const order = { id: 'o1', customer_id: 'c1', total_dzd: 1200, shop_amount_dzd: 1000, driver_amount_dzd: 200, cancel_reason: null, shop: { name: 'Boulangerie', owner_id: 's1', lat: 0, lng: 0 } }
  it('relance les livreurs proches', () => {
    const [m] = messagesFor('reminder', order, ['d1', 'd2'])
    expect(m.to).toEqual(['d1', 'd2'])
    expect(m.payload.title).toBe('Course toujours disponible')
  })
  it('prévient le client et la boutique de l’annulation', () => {
    const [m] = messagesFor('expired', order)
    expect(m.to).toEqual(['c1', 's1'])
    expect(m.payload.url).toBe('/orders/o1')
  })
  it('sans réponse de la boutique, chacun a son message', () => {
    const [client, shop] = messagesFor('no_answer', order)
    expect([client.to, client.payload.url]).toEqual([['c1'], '/orders/o1'])
    expect(client.payload.body).toContain('Boulangerie n’a pas répondu à temps')
    expect([shop.to, shop.payload.url]).toEqual([['s1'], '/boutique/orders'])
  })

  beforeEach(() => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test'
    rpc.mockReset()
    notifyOrderEvent.mockReset()
  })
  it('la route envoie chaque événement récupéré', async () => {
    rpc.mockResolvedValue({ data: [{ order_id: 'o1', kind: 'reminder' }, { order_id: 'o2', kind: 'expired' }], error: null })
    const res = await POST()
    expect(await res.json()).toEqual({ sent: 2 })
    expect(rpc).toHaveBeenCalledWith('claim_order_timeout_events')
    expect(notifyOrderEvent).toHaveBeenCalledWith('reminder', 'o1')
    expect(notifyOrderEvent).toHaveBeenCalledWith('expired', 'o2')
  })
})
