import { distanceKm, type Point } from '@/lib/geo/distance'
import type { Course } from '@/lib/queries/courses'

export type Stop = Point & { orderId: string; kind: 'pickup' | 'dropoff'; name: string | null; address: string }

function stopsOf(c: Course): Stop[] {
  const dropoff: Stop = { orderId: c.id, kind: 'dropoff', name: null, address: c.delivery_address, lat: c.delivery_lat, lng: c.delivery_lng }
  if (c.status === 'picked_up' || !c.pickup) return [dropoff]
  const { name, address, lat, lng } = c.pickup
  return [{ orderId: c.id, kind: 'pickup', name: c.kind === 'shop' ? name : null, address, lat, lng }, dropoff]
}

/**
 * Arrêts qui restent pour les courses en cours, dans l'ordre le plus court.
 * On ne livre jamais avant d'avoir récupéré. Deux courses = quatre arrêts au plus.
 */
export function planStops(from: Point | null, courses: Course[]): Stop[] {
  let best: Stop[] = []
  let bestKm = Infinity
  const walk = (at: Point | null, left: Stop[][], done: Stop[], km: number) => {
    if (km >= bestKm) return
    if (left.every((stops) => stops.length === 0)) {
      best = done
      bestKm = km
      return
    }
    left.forEach((stops, i) => {
      const [next, ...rest] = stops
      if (next) walk(next, left.map((s, j) => (j === i ? rest : s)), [...done, next], km + (at ? distanceKm(at, next) : 0))
    })
  }
  walk(from, courses.map(stopsOf), [], 0)
  return best
}
