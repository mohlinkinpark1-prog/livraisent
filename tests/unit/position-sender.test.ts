import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { queueKey, startPositionSender, type PositionSource } from '@/lib/geo/position-sender'
import type { Fix as LatLng } from '@/lib/geo/position-sender'

const upsert = vi.fn()
const supabase = { from: vi.fn(() => ({ upsert })) }

function fakeSource() {
  let emit: (p: LatLng) => void = () => {}
  let fail: (e: string) => void = () => {}
  const stop = vi.fn()
  const source: PositionSource = {
    watch(cb, onError) {
      emit = cb
      fail = onError
      return stop
    },
  }
  return { source, emit: (p: LatLng) => emit(p), fail: (e: string) => fail(e), stop }
}

function setOnline(value: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value })
}

describe('envoi de la position pendant la course', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-20T12:00:00Z'))
    localStorage.clear()
    upsert.mockReset().mockResolvedValue({ error: null })
    supabase.from.mockClear()
    setOnline(true)
  })
  afterEach(() => vi.useRealTimers())

  const start = (source: PositionSource) => startPositionSender('o1', 'd1', { source, supabase: supabase as never })

  it('envoie la position du livreur dans order_tracking', async () => {
    const s = fakeSource()
    const stop = start(s.source)
    s.emit({ lat: 36.75, lng: 3.05 })
    await vi.advanceTimersByTimeAsync(0)
    expect(supabase.from).toHaveBeenCalledWith('order_tracking')
    expect(upsert).toHaveBeenCalledWith(
      { order_id: 'o1', driver_id: 'd1', lat: 36.75, lng: 3.05, updated_at: '2026-12-20T12:00:00.000Z', accuracy_m: null },
      { onConflict: 'order_id' },
    )
    stop()
    expect(s.stop).toHaveBeenCalled()
  })

  it('pas plus d’un envoi toutes les 5 s', async () => {
    const s = fakeSource()
    const stop = start(s.source)
    s.emit({ lat: 1, lng: 1 })
    await vi.advanceTimersByTimeAsync(2_000)
    s.emit({ lat: 2, lng: 2 })
    await vi.advanceTimersByTimeAsync(3_000)
    s.emit({ lat: 3, lng: 3 })
    await vi.advanceTimersByTimeAsync(0)
    expect(upsert).toHaveBeenCalledTimes(2)
    expect(upsert.mock.calls[1][0]).toMatchObject({ lat: 3, lng: 3 })
    stop()
  })

  it('envoie aussi la précision (arrondie)', async () => {
    const s = fakeSource()
    const stop = start(s.source)
    s.emit({ lat: 35.72, lng: -0.66, accuracy: 42_312.4 })
    await vi.advanceTimersByTimeAsync(0)
    expect(upsert.mock.calls[0][0]).toMatchObject({ lat: 35.72, accuracy_m: 42_312 })
    stop()
  })

  it('met les positions en file hors ligne et les renvoie à la reconnexion', async () => {
    const s = fakeSource()
    const stop = start(s.source)
    setOnline(false)
    s.emit({ lat: 36.75, lng: 3.05 })
    await vi.advanceTimersByTimeAsync(0)
    expect(upsert).not.toHaveBeenCalled()
    expect(JSON.parse(localStorage.getItem(queueKey('o1'))!)).toHaveLength(1)

    setOnline(true)
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(0)
    expect(upsert).toHaveBeenCalledTimes(1)
    expect(upsert.mock.calls[0][0]).toMatchObject({ lat: 36.75, lng: 3.05 })
    expect(localStorage.getItem(queueKey('o1'))).toBeNull()
    stop()
  })

  it('un envoi raté reste en file, dans l’ordre', async () => {
    const s = fakeSource()
    const stop = start(s.source)
    upsert.mockResolvedValueOnce({ error: { message: 'réseau' } })
    s.emit({ lat: 1, lng: 1 })
    await vi.advanceTimersByTimeAsync(5_000)
    setOnline(false)
    s.emit({ lat: 2, lng: 2 })
    await vi.advanceTimersByTimeAsync(0)
    expect(JSON.parse(localStorage.getItem(queueKey('o1'))!).map((p: LatLng) => p.lat)).toEqual([1, 2])

    setOnline(true)
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(0)
    expect(upsert.mock.calls.slice(1).map((c) => c[0].lat)).toEqual([1, 2])
    expect(localStorage.getItem(queueKey('o1'))).toBeNull()
    stop()
  })

  it('stop() n’écoute plus la reconnexion', async () => {
    const s = fakeSource()
    const stop = start(s.source)
    setOnline(false)
    s.emit({ lat: 1, lng: 1 })
    await vi.advanceTimersByTimeAsync(0)
    stop()
    setOnline(true)
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(0)
    expect(upsert).not.toHaveBeenCalled()
  })

  it('signale une erreur GPS sans s’arrêter', async () => {
    const s = fakeSource()
    const onError = vi.fn()
    const stop = startPositionSender('o1', 'd1', { source: s.source, supabase: supabase as never, onError })
    s.fail('Localisation refusée')
    expect(onError).toHaveBeenCalledWith('Localisation refusée')
    s.emit({ lat: 1, lng: 1 })
    await vi.advanceTimersByTimeAsync(0)
    expect(upsert).toHaveBeenCalledTimes(1)
    stop()
  })
})
