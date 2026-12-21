import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const native = vi.hoisted(() => ({ value: true }))
const plugin = vi.hoisted(() => ({ addWatcher: vi.fn(), removeWatcher: vi.fn(), openSettings: vi.fn() }))
const http = vi.hoisted(() => ({ request: vi.fn() }))
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => native.value },
  CapacitorHttp: http,
  registerPlugin: () => plugin,
}))

import { startNativeHeartbeat, stopNativeHeartbeat } from '@/lib/geo/native-heartbeat'
import type { Fix, PositionSource } from '@/lib/geo/position-sender'
import { defaultPositionSource, GPS_DENIED } from '@/lib/geo/position-source'
import { backgroundFetch } from '@/lib/native/background-fetch'

const notice = { title: 'Course en cours', message: 'Suivi' }
type Callback = (l?: { latitude: number; longitude: number; accuracy: number }, e?: { code?: string }) => void
const lastCallback = () => plugin.addWatcher.mock.lastCall![1] as Callback
const settle = () => vi.advanceTimersByTimeAsync(0)

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
}

beforeEach(() => {
  vi.useFakeTimers()
  native.value = true
  setHidden(false)
  plugin.addWatcher.mockReset().mockResolvedValue('w1')
  plugin.removeWatcher.mockReset().mockResolvedValue(undefined)
  http.request.mockReset()
})
afterEach(() => {
  stopNativeHeartbeat()
  setHidden(false)
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('source de position', () => {
  it('dans l’app Android, suit en arrière-plan puis retire le suivi', async () => {
    const cb = vi.fn()
    const stop = defaultPositionSource(notice).watch(cb, vi.fn())
    await settle()
    expect(plugin.addWatcher.mock.calls[0][0]).toMatchObject({ backgroundTitle: 'Course en cours', backgroundMessage: 'Suivi' })
    lastCallback()({ latitude: 36.7, longitude: 3.1, accuracy: 8 })
    expect(cb).toHaveBeenCalledWith({ lat: 36.7, lng: 3.1, accuracy: 8 })
    stop()
    expect(plugin.removeWatcher).toHaveBeenCalledWith({ id: 'w1' })
  })

  it('arrêtée avant la réponse du téléphone, ne laisse pas de suivi derrière elle', async () => {
    defaultPositionSource(notice).watch(vi.fn(), vi.fn())()
    expect(plugin.removeWatcher).not.toHaveBeenCalled()
    await settle()
    expect(plugin.removeWatcher).toHaveBeenCalledWith({ id: 'w1' })
  })

  it('réessaie quand le service GPS n’est pas encore prêt', async () => {
    plugin.addWatcher.mockRejectedValueOnce(new Error('Service not running.'))
    const onError = vi.fn()
    const stop = defaultPositionSource(notice).watch(vi.fn(), onError)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(plugin.addWatcher).toHaveBeenCalledTimes(2)
    expect(onError).not.toHaveBeenCalled()
    stop()
  })

  it('position refusée : prévient, puis reprend au retour des réglages', async () => {
    const onError = vi.fn()
    const stop = defaultPositionSource(notice).watch(vi.fn(), onError)
    await settle()
    lastCallback()(undefined, { code: 'NOT_AUTHORIZED' })
    expect(onError).toHaveBeenCalledWith(GPS_DENIED)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(plugin.addWatcher).toHaveBeenCalledTimes(2)
    stop()
  })

  it('dans un navigateur, garde navigator.geolocation', () => {
    native.value = false
    const geolocation = { watchPosition: vi.fn(() => 7), clearWatch: vi.fn() }
    vi.stubGlobal('navigator', { geolocation })
    defaultPositionSource(notice).watch(vi.fn(), vi.fn())()
    expect(geolocation.watchPosition).toHaveBeenCalled()
    expect(geolocation.clearWatch).toHaveBeenCalledWith(7)
    expect(plugin.addWatcher).not.toHaveBeenCalled()
  })
})

describe('livreur en ligne dans l’app Android', () => {
  function setup(userId: string | null = 'd1') {
    let emit: (f: Fix) => void = () => {}
    const stop = vi.fn()
    const watch = vi.fn<PositionSource['watch']>((cb) => {
      emit = cb
      return stop
    })
    const update = vi.fn(() => ({ eq: vi.fn().mockResolvedValue({ error: null }) }))
    const getSession = vi.fn().mockResolvedValue({ data: { session: userId ? { user: { id: userId } } : null }, error: null })
    const supabase = { from: () => ({ update }), auth: { getSession } } as never
    return { source: { watch }, watch, stop, update, supabase, emit: (f: Fix) => emit(f) }
  }

  it('envoie au plus une position toutes les 30 s', async () => {
    const s = setup()
    startNativeHeartbeat('d1', s)
    s.emit({ lat: 1, lng: 2 })
    await settle()
    s.emit({ lat: 1.1, lng: 2 })
    await settle()
    expect(s.update).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(30_000)
    s.emit({ lat: 1.2, lng: 2 })
    await settle()
    expect(s.update).toHaveBeenLastCalledWith(expect.objectContaining({ current_lat: 1.2 }))
  })

  it('garde un seul suivi quand on revient sur la page', () => {
    const s = setup()
    startNativeHeartbeat('d1', s)
    startNativeHeartbeat('d1', s)
    expect(s.watch).toHaveBeenCalledTimes(1)
  })

  it.each([null, 'autre'])('s’arrête si le livreur n’est plus connecté (%s)', async (user) => {
    const s = setup(user)
    startNativeHeartbeat('d1', s)
    s.emit({ lat: 1, lng: 2 })
    await settle()
    expect(s.update).not.toHaveBeenCalled()
    expect(s.stop).toHaveBeenCalled()
  })
})

describe('requêtes en arrière-plan', () => {
  it('app visible : fetch normal', async () => {
    const f = vi.fn().mockResolvedValue(new Response('ok'))
    vi.stubGlobal('fetch', f)
    await backgroundFetch('https://x.test')
    expect(f).toHaveBeenCalled()
    expect(http.request).not.toHaveBeenCalled()
  })

  it('app cachée : réseau natif, JSON et réponse vide gérés', async () => {
    setHidden(true)
    http.request.mockResolvedValueOnce({ status: 201, headers: { 'Content-Type': 'application/json' }, data: { a: 1 } })
    const res = await backgroundFetch('https://x.test', { method: 'POST', headers: { apikey: 'k' }, body: '{"b":2}' })
    expect(http.request.mock.calls[0][0]).toMatchObject({ method: 'POST', headers: { apikey: 'k' }, data: '{"b":2}' })
    expect(await res.json()).toEqual({ a: 1 })
    http.request.mockResolvedValueOnce({ status: 204, headers: {}, data: '' })
    expect((await backgroundFetch('https://x.test')).status).toBe(204)
  })
})
