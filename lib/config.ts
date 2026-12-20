import type { LatLng } from '@/lib/types'

/** Centre par défaut des cartes : Alger, sauf réglage NEXT_PUBLIC_DEFAULT_LAT/LNG. */
export function defaultCenter(): LatLng {
  const lat = Number(process.env.NEXT_PUBLIC_DEFAULT_LAT)
  const lng = Number(process.env.NEXT_PUBLIC_DEFAULT_LNG)
  return Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)
    ? { lat, lng }
    : { lat: 36.7538, lng: 3.0588 }
}
