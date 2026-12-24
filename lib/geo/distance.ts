import type { T } from '@/lib/i18n/core'

export type Point = { lat: number; lng: number }

/** Distance à vol d'oiseau en kilomètres (formule de haversine). */
export function distanceKm(a: Point, b: Point): number {
  const R = 6371
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** « 850 m » ou « 3,2 km ». */
export function formatKm(km: number, t: T = (fr) => fr): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} ${t('m')}`
  return `${km.toLocaleString('fr-DZ', { maximumFractionDigits: 1 })} ${t('km')}`
}
