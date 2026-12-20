import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reverseGeocode, searchAddress } from '@/lib/geo/geocode'

describe('geocode', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_MAP_PROVIDER', 'maptiler')
    vi.stubEnv('NEXT_PUBLIC_MAP_API_KEY', 'k')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('searchAddress renvoie les lieux avec lat/lng inversés depuis [lng, lat]', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({
        features: [
          { place_name: 'Boulangerie, Alger', geometry: { coordinates: [3.05, 36.76] } },
          { place_name: 'Boulangerie, Oran', geometry: { coordinates: [-0.64, 35.69] } },
        ],
      })),
    )
    vi.stubGlobal('fetch', fetchMock)
    const places = await searchAddress('boulangerie')
    expect(places).toEqual([
      { label: 'Boulangerie, Alger', lat: 36.76, lng: 3.05 },
      { label: 'Boulangerie, Oran', lat: 35.69, lng: -0.64 },
    ])
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain('country=dz')
  })

  it('renvoie [] sans appeler le réseau pour une recherche trop courte', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await searchAddress(' a ')).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('renvoie [] si le réseau échoue ou répond une erreur (jamais d’exception)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
    expect(await searchAddress('alger')).toEqual([])
    vi.stubGlobal('fetch', vi.fn(async () => new Response('quota', { status: 429 })))
    expect(await searchAddress('alger')).toEqual([])
  })

  it('reverseGeocode renvoie le libellé ou null', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ features: [{ place_name: 'Cité 5 Juillet, Bab Ezzouar', center: [3.18, 36.72] }] }))))
    expect(await reverseGeocode({ lat: 36.72, lng: 3.18 })).toBe('Cité 5 Juillet, Bab Ezzouar')
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
    expect(await reverseGeocode({ lat: 36.72, lng: 3.18 })).toBeNull()
  })
})
