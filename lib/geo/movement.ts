import { distanceKm } from '@/lib/geo/distance'
import type { LatLng } from '@/lib/types'

const rad = (d: number) => (d * Math.PI) / 180

/** Cap en degrés depuis le nord (0 à 360). */
export function bearing(from: LatLng, to: LatLng): number {
  const dLng = rad(to.lng - from.lng)
  const y = Math.sin(dLng) * Math.cos(rad(to.lat))
  const x = Math.cos(rad(from.lat)) * Math.sin(rad(to.lat)) - Math.sin(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.cos(dLng)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

/** Au-delà, l'itinéraire ne correspond plus au trajet : on le montre en entier. */
const OFF_ROUTE_KM = 0.15

/** Ce qu'il reste à parcourir : coupe l'itinéraire à l'endroit le plus proche du livreur. */
export function remainingRoute(route: GeoJSON.LineString, at: LatLng): GeoJSON.LineString {
  const kx = Math.cos(rad(at.lat))
  let best = { d2: Infinity, index: 0, point: route.coordinates[0] }
  for (let i = 0; i < route.coordinates.length - 1; i++) {
    const [ax, ay] = route.coordinates[i]
    const [bx, by] = route.coordinates[i + 1]
    const dx = (bx - ax) * kx
    const dy = by - ay
    const px = (at.lng - ax) * kx
    const py = at.lat - ay
    const length2 = dx * dx + dy * dy
    const f = length2 === 0 ? 0 : Math.min(1, Math.max(0, (px * dx + py * dy) / length2))
    const d2 = (px - f * dx) ** 2 + (py - f * dy) ** 2
    if (d2 < best.d2) best = { d2, index: i, point: [ax + f * (bx - ax), ay + f * (by - ay)] }
  }
  if (best.d2 === Infinity || distanceKm(at, { lat: best.point[1], lng: best.point[0] }) > OFF_ROUTE_KM) return route
  return { type: 'LineString', coordinates: [best.point, ...route.coordinates.slice(best.index + 1)] }
}
