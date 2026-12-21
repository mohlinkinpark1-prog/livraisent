import 'server-only'
import type { RouteProfile, RouteResult } from '@/lib/geo/route'
import type { LatLng } from '@/lib/types'

// api.openrouteservice.org est fermé depuis le 24/11/2026 : même service, même clé, nouvelle adresse HeiGIT
const ORS_URL = 'https://api.heigit.org/openrouteservice/v2/directions'
const CACHE_MS = 30_000
const cache = new Map<string, { at: number; value: RouteResult }>()

function cacheKey(profile: RouteProfile, from: LatLng, to: LatLng): string {
  const r = (n: number) => n.toFixed(4) // ~10 m : un livreur arrêté réutilise le même itinéraire
  return `${profile}:${r(from.lat)},${r(from.lng)}:${r(to.lat)},${r(to.lng)}`
}

/** Lit la réponse GeoJSON d'OpenRouteService. */
export function parseOrsRoute(json: unknown): RouteResult | null {
  const feature = (json as { features?: Array<Record<string, unknown>> } | null)?.features?.[0]
  const geometry = feature?.geometry as GeoJSON.LineString | undefined
  const summary = (feature?.properties as { summary?: { distance?: unknown; duration?: unknown } } | undefined)?.summary
  if (geometry?.type !== 'LineString' || !Array.isArray(geometry.coordinates)) return null
  const distance = typeof summary?.distance === 'number' ? summary.distance : 0
  const duration = typeof summary?.duration === 'number' ? summary.duration : 0
  return { distanceMeters: distance, durationSeconds: duration, geometry }
}

/** Itinéraire OpenRouteService, mis en cache 30 s par couple de points (quota journalier gratuit). */
export async function fetchOrsRoute(
  profile: RouteProfile,
  from: LatLng,
  to: LatLng,
  opts: { apiKey?: string; fetcher?: typeof fetch; now?: number } = {},
): Promise<RouteResult | null> {
  const apiKey = opts.apiKey ?? process.env.ORS_API_KEY
  if (!apiKey) return null
  const now = opts.now ?? Date.now()
  const key = cacheKey(profile, from, to)
  const hit = cache.get(key)
  if (hit && now - hit.at < CACHE_MS) return hit.value

  try {
    const res = await (opts.fetcher ?? fetch)(`${ORS_URL}/${profile}/geojson`, {
      method: 'POST',
      headers: { Authorization: apiKey, 'Content-Type': 'application/json', Accept: 'application/geo+json' },
      body: JSON.stringify({ coordinates: [[from.lng, from.lat], [to.lng, to.lat]] }),
      signal: AbortSignal.timeout(8_000),
    })
    if (!res.ok) return null
    const value = parseOrsRoute(await res.json())
    if (!value) return null
    if (cache.size > 500) cache.clear()
    cache.set(key, { at: now, value })
    return value
  } catch {
    return null
  }
}

/** Pour les tests. */
export function clearRouteCache() {
  cache.clear()
}
