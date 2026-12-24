import { translator, type T } from '@/lib/i18n/core'
import type { LatLng } from '@/lib/types'

export type RouteProfile = 'driving-car' | 'cycling-regular'
export type RouteResult = { distanceMeters: number; durationSeconds: number; geometry: GeoJSON.LineString }

/** Vélo → profil vélo ; moto, scooter, voiture → profil voiture. */
export function profileForVehicle(vehicle: string | null | undefined): RouteProfile {
  return vehicle === 'vélo' ? 'cycling-regular' : 'driving-car'
}

/**
 * Itinéraire entre deux points, via la route Next /api/route (la clé
 * OpenRouteService reste côté serveur). null si indisponible.
 */
export async function getRoute(
  from: LatLng,
  to: LatLng,
  profile: RouteProfile = 'driving-car',
  fetcher: typeof fetch = fetch,
): Promise<RouteResult | null> {
  try {
    const res = await fetcher('/api/route', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, profile }),
    })
    if (!res.ok) return null
    const json = (await res.json()) as Partial<RouteResult>
    if (
      typeof json.distanceMeters !== 'number' ||
      typeof json.durationSeconds !== 'number' ||
      json.geometry?.type !== 'LineString'
    ) {
      return null
    }
    return json as RouteResult
  } catch {
    return null
  }
}

/** « 12 min », « 1 h 05 ». */
export function formatDuration(seconds: number, t: T = translator('fr')): string {
  const min = Math.max(1, Math.round(seconds / 60))
  if (min < 60) return t('{n} min', { n: min })
  return t('{h} h {m}', { h: Math.floor(min / 60), m: String(min % 60).padStart(2, '0') })
}
