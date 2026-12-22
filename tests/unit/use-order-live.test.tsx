import { act, render, renderHook, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OrderStatus } from '@/lib/types'

type Handler = (payload: { new: Record<string, unknown> }) => void
const handlers: Array<{ table: string; filter: string; cb: Handler }> = []
const removeChannel = vi.fn()
const channel = {
  on: vi.fn((_type: string, opts: { table: string; filter: string }, cb: Handler) => {
    handlers.push({ table: opts.table, filter: opts.filter, cb })
    return channel
  }),
  subscribe: vi.fn((cb?: (status: string) => void) => {
    onStatus = cb
    return channel
  }),
}
let onStatus: ((status: string) => void) | undefined
/** Ligne renvoyée par la base quand l'écran relit la commande. */
const maybeSingle = vi.fn()
const query = { select: () => query, eq: () => query, maybeSingle }
vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: () => ({ channel: vi.fn(() => channel), removeChannel, from: () => query }),
}))
// abonnement immédiat dans les tests (le vrai attend la session)
vi.mock('@/lib/supabase/realtime', () => ({ authRealtime: () => ({ then: (cb: () => void) => cb() }) }))
vi.mock('@/components/map/MapView', () => ({ MapView: () => <div data-testid="map" /> }))
vi.mock('@/lib/geo/route', async (orig) => ({ ...(await orig<object>()), getRoute: vi.fn().mockResolvedValue(null) }))

const { useOrderLive } = await import('@/hooks/useOrderLive')
const { DeliveryTracker, freshness } = await import('@/components/map/DeliveryTracker')

function emit(table: string, row: Record<string, unknown>) {
  act(() => handlers.filter((h) => h.table === table).forEach((h) => h.cb({ new: row })))
}

const initial = { id: 'o1', status: 'pending' as const, driver_id: null, cancel_reason: null }

describe('useOrderLive', () => {
  beforeEach(() => {
    handlers.length = 0
    removeChannel.mockClear()
    maybeSingle.mockReset().mockResolvedValue({ data: null })
  })

  it('s’abonne à la commande et à la position du livreur', () => {
    renderHook(() => useOrderLive('o1', initial))
    expect(handlers.map((h) => [h.table, h.filter])).toEqual([
      ['orders', 'id=eq.o1'],
      ['order_tracking', 'order_id=eq.o1'],
    ])
  })

  it('met à jour la commande à la réception d’un changement', () => {
    const { result } = renderHook(() => useOrderLive('o1', initial))
    emit('orders', { id: 'o1', status: 'accepted' })
    expect(result.current.order.status).toBe('accepted')
  })

  it('suit la position du livreur', () => {
    const { result } = renderHook(() => useOrderLive('o1', initial))
    emit('order_tracking', { order_id: 'o1', lat: 36.7, lng: 3.1, updated_at: '2026-12-20T12:00:00Z' })
    expect(result.current.driverPosition).toEqual({ lat: 36.7, lng: 3.1, updatedAt: '2026-12-20T12:00:00Z', accuracyM: null })
  })

  // Statuts bloqués : le direct peut rater un changement (téléphone en veille,
  // réseau coupé). L'écran doit alors suivre la page rechargée et la base.
  it('suit la page serveur rechargée', () => {
    const { result, rerender } = renderHook(({ o }) => useOrderLive('o1', o), { initialProps: { o: { ...initial, status: 'pending' as OrderStatus } } })
    rerender({ o: { ...initial, status: 'ready' } })
    expect(result.current.order.status).toBe('ready')
  })

  it('une page rechargée identique n’efface pas un changement reçu en direct', () => {
    const { result, rerender } = renderHook(({ o }) => useOrderLive('o1', o), { initialProps: { o: { ...initial } } })
    emit('orders', { id: 'o1', status: 'accepted' })
    rerender({ o: { ...initial } })
    expect(result.current.order.status).toBe('accepted')
  })

  it.each([
    ['à la connexion du direct', () => onStatus?.('SUBSCRIBED')],
    ['au retour du réseau', () => window.dispatchEvent(new Event('online'))],
    ['au retour sur l’app', () => document.dispatchEvent(new Event('visibilitychange'))],
  ])('relit la commande %s', async (_name, trigger) => {
    const { result } = renderHook(() => useOrderLive('o1', initial))
    maybeSingle.mockResolvedValue({ data: { id: 'o1', status: 'picked_up', driver_id: 'd1', cancel_reason: null } })
    await act(async () => trigger())
    expect(result.current.order.status).toBe('picked_up')
  })

  it('oublie la position quand le livreur change', () => {
    const { result } = renderHook(() => useOrderLive('o1', { ...initial, driver_id: 'd1' as string | null }))
    emit('order_tracking', { order_id: 'o1', lat: 36.7, lng: 3.1, updated_at: '2026-12-20T12:00:00Z' })
    emit('orders', { id: 'o1', status: 'ready', driver_id: null })
    expect(result.current.driverPosition).toBeNull()
  })

  it('se désabonne au démontage', () => {
    const { unmount } = renderHook(() => useOrderLive('o1', initial))
    unmount()
    expect(removeChannel).toHaveBeenCalledWith(channel)
  })
})

describe('fraîcheur de la position', () => {
  const now = new Date('2026-12-20T12:10:00Z')

  it('« En direct » sous 2 minutes, « Position il y a X min » au-delà', () => {
    expect(freshness('2026-12-20T12:09:00Z', now)).toEqual({ live: true, label: 'En direct', minutes: 0 })
    expect(freshness('2026-12-20T12:05:00Z', now)).toEqual({ live: false, label: 'Position il y a 5 min', minutes: 5 })
  })

  it('affiche une position périmée au-delà de 2 minutes', () => {
    vi.useFakeTimers()
    vi.setSystemTime(now)
    render(
      <DeliveryTracker
        status="picked_up"
        shop={{ lat: 36.75, lng: 3.05, name: 'A' }}
        destination={{ lat: 36.72, lng: 3.18 }}
        driverPosition={{ lat: 36.73, lng: 3.1, updatedAt: '2026-12-20T12:05:00Z' }}
      />,
    )
    expect(screen.getByText(/Position il y a .* min/)).toBeTruthy()
    vi.useRealTimers()
  })

  it('signale une position approximative (PC sans GPS) et ne donne pas d’heure d’arrivée', () => {
    vi.useFakeTimers()
    vi.setSystemTime(now)
    render(
      <DeliveryTracker
        status="assigned"
        shop={{ lat: 35.09, lng: -1.84, name: 'A' }}
        destination={{ lat: 35.08, lng: -1.8 }}
        driverPosition={{ lat: 35.72, lng: -0.66, updatedAt: '2026-12-20T12:09:30Z', accuracyM: 40_000 }}
      />,
    )
    expect(screen.getByText('Position approximative du livreur (à 40 km près)')).toBeTruthy()
    expect(screen.queryByText(/Arrivée/)).toBeNull()
    vi.useRealTimers()
  })
})
