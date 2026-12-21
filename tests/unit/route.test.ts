import { describe, expect, it, vi } from 'vitest'
import { formatDuration, getRoute, profileForVehicle } from '@/lib/geo/route'

const line: GeoJSON.LineString = { type: 'LineString', coordinates: [[3.05, 36.75], [3.18, 36.72]] }

describe('getRoute', () => {
  it('renvoie distance, durée et tracé', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ distanceMeters: 12000, durationSeconds: 900, geometry: line })),
    )
    const route = await getRoute({ lat: 36.75, lng: 3.05 }, { lat: 36.72, lng: 3.18 }, 'driving-car', fetcher)
    expect(route).toEqual({ distanceMeters: 12000, durationSeconds: 900, geometry: line })
    expect(fetcher).toHaveBeenCalledWith('/api/route', expect.objectContaining({ method: 'POST' }))
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
      from: { lat: 36.75, lng: 3.05 },
      to: { lat: 36.72, lng: 3.18 },
      profile: 'driving-car',
    })
  })

  it('renvoie null en cas d’erreur réseau ou de réponse invalide', async () => {
    const down = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await getRoute({ lat: 0, lng: 0 }, { lat: 1, lng: 1 }, 'driving-car', down)).toBeNull()
    const bad = vi.fn().mockResolvedValue(new Response('{}', { status: 502 }))
    expect(await getRoute({ lat: 0, lng: 0 }, { lat: 1, lng: 1 }, 'driving-car', bad)).toBeNull()
  })

  it('profil vélo pour les vélos, voiture sinon', () => {
    expect(profileForVehicle('vélo')).toBe('cycling-regular')
    expect(profileForVehicle('moto')).toBe('driving-car')
  })

  it('formate la durée', () => {
    expect(formatDuration(30)).toBe('1 min')
    expect(formatDuration(900)).toBe('15 min')
    expect(formatDuration(3900)).toBe('1 h 05')
  })
})
