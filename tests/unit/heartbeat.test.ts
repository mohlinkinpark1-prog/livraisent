import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HEARTBEAT_MS, startHeartbeat } from '@/lib/geo/heartbeat'

const update = vi.fn()
const eq = vi.fn()
const supabase = { from: vi.fn(() => ({ update })) }
const getCurrentPosition = vi.fn()

function okPosition(lat = 36.75, lng = 3.05) {
  getCurrentPosition.mockImplementation((ok: PositionCallback) =>
    ok({ coords: { latitude: lat, longitude: lng } } as GeolocationPosition),
  )
}

describe('heartbeat du livreur', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-20T12:00:00Z'))
    update.mockReset().mockReturnValue({ eq })
    eq.mockReset().mockResolvedValue({ error: null })
    supabase.from.mockClear()
    getCurrentPosition.mockReset()
  })
  afterEach(() => vi.useRealTimers())

  const deps = () => ({ supabase: supabase as never, geolocation: { getCurrentPosition } as unknown as Geolocation })

  it('envoie la position toutes les 30 s', async () => {
    okPosition()
    const stop = startHeartbeat('d1', deps())
    expect(getCurrentPosition).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS)
    expect(HEARTBEAT_MS).toBe(30_000)
    expect(getCurrentPosition).toHaveBeenCalledTimes(1)
    expect(supabase.from).toHaveBeenCalledWith('driver_profiles')
    expect(update).toHaveBeenCalledWith({
      current_lat: 36.75,
      current_lng: 3.05,
      last_seen_at: '2026-12-20T12:00:30.000Z',
      accuracy_m: null,
    })
    expect(eq).toHaveBeenCalledWith('id', 'd1')
    stop()
  })

  it('stop() arrête les envois suivants', async () => {
    okPosition()
    const stop = startHeartbeat('d1', deps())
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS)
    stop()
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS * 3)
    expect(getCurrentPosition).toHaveBeenCalledTimes(1)
  })

  it('une erreur de géolocalisation n’arrête pas les envois suivants', async () => {
    okPosition()
    getCurrentPosition.mockImplementationOnce((_ok: PositionCallback, fail: PositionErrorCallback) =>
      fail({ code: 1, message: 'refusé' } as GeolocationPositionError),
    )
    const stop = startHeartbeat('d1', deps())
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS) // erreur
    expect(update).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS) // repasse par okPosition
    expect(update).toHaveBeenCalledTimes(1)
    stop()
  })

  it('peut envoyer une première position tout de suite', async () => {
    okPosition()
    const stop = startHeartbeat('d1', { ...deps(), immediate: true })
    await vi.advanceTimersByTimeAsync(0)
    expect(getCurrentPosition).toHaveBeenCalledTimes(1)
    stop()
  })
})
