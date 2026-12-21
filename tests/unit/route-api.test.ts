import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
let claims: { sub: string } | null = { sub: 'u1' }
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({ auth: { getClaims: async () => ({ data: claims ? { claims } : null }) } }),
}))

const { POST } = await import('@/app/api/route/route')
const { clearRouteCache, fetchOrsRoute, parseOrsRoute } = await import('@/lib/geo/ors')

const ors = {
  features: [
    {
      geometry: { type: 'LineString', coordinates: [[3.05, 36.75], [3.18, 36.72]] },
      properties: { summary: { distance: 12000.5, duration: 901.2 } },
    },
  ],
}
const req = (body: unknown) => new Request('http://localhost/api/route', { method: 'POST', body: JSON.stringify(body) })

describe('route /api/route', () => {
  beforeEach(() => {
    claims = { sub: 'u1' }
    clearRouteCache()
    vi.unstubAllGlobals()
    vi.stubEnv('ORS_API_KEY', 'cle-de-test')
  })

  it('exige une connexion', async () => {
    claims = null
    const res = await POST(req({ from: { lat: 1, lng: 1 }, to: { lat: 2, lng: 2 } }))
    expect(res.status).toBe(401)
  })

  it('refuse des coordonnées invalides', async () => {
    const res = await POST(req({ from: { lat: 200, lng: 1 }, to: { lat: 2, lng: 2 } }))
    expect(res.status).toBe(400)
  })

  it('appelle ORS avec la clé côté serveur et renvoie l’itinéraire', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(ors)))
    vi.stubGlobal('fetch', fetcher)
    const res = await POST(req({ from: { lat: 36.75, lng: 3.05 }, to: { lat: 36.72, lng: 3.18 }, profile: 'cycling-regular' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ distanceMeters: 12000.5, durationSeconds: 901.2 })
    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe('https://api.heigit.org/openrouteservice/v2/directions/cycling-regular/geojson')
    expect(init.headers.Authorization).toBe('cle-de-test')
    expect(JSON.parse(init.body)).toEqual({ coordinates: [[3.05, 36.75], [3.18, 36.72]] })
  })

  it('met en cache 30 s par couple de points', async () => {
    const fetcher = vi.fn().mockImplementation(async () => new Response(JSON.stringify(ors)))
    const from = { lat: 36.75, lng: 3.05 }
    const to = { lat: 36.72, lng: 3.18 }
    await fetchOrsRoute('driving-car', from, to, { fetcher, now: 0 })
    await fetchOrsRoute('driving-car', from, to, { fetcher, now: 29_000 })
    expect(fetcher).toHaveBeenCalledTimes(1)
    await fetchOrsRoute('driving-car', from, to, { fetcher, now: 31_000 })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('ORS indisponible → 502', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('quota', { status: 429 })))
    const res = await POST(req({ from: { lat: 1, lng: 1 }, to: { lat: 2, lng: 2 } }))
    expect(res.status).toBe(502)
  })

  it('ignore une réponse sans tracé', () => {
    expect(parseOrsRoute({ features: [] })).toBeNull()
  })
})
