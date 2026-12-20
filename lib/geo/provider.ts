import type { LatLng } from '@/lib/types'

export type Place = { label: string; lat: number; lng: number }
export type MapProviderName = 'maptiler' | 'stadia'

export type MapProvider = {
  name: MapProviderName
  /** Style vectoriel MapLibre, clé incluse. */
  styleUrl: string
  /** Recherche d'adresse limitée à l'Algérie, en français. */
  geocodeUrl(query: string, focus?: LatLng): string
  reverseGeocodeUrl(point: LatLng): string
  parseGeocode(json: unknown): Place[]
}

type Env = Record<string, string | undefined>

// Les variables NEXT_PUBLIC_* ne sont injectées dans le navigateur que si
// elles sont écrites en toutes lettres : ne pas lire process.env dynamiquement.
function publicEnv(): Env {
  return {
    NEXT_PUBLIC_MAP_PROVIDER: process.env.NEXT_PUBLIC_MAP_PROVIDER,
    NEXT_PUBLIC_MAP_API_KEY: process.env.NEXT_PUBLIC_MAP_API_KEY,
  }
}

function isFiniteNumber(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n)
}

/** Lit un tableau GeoJSON [lng, lat] et le renvoie en { lat, lng }. */
function toLatLng(coords: unknown): LatLng | null {
  if (!Array.isArray(coords) || !isFiniteNumber(coords[0]) || !isFiniteNumber(coords[1])) return null
  return { lat: coords[1], lng: coords[0] }
}

function features(json: unknown): Record<string, unknown>[] {
  const f = (json as { features?: unknown } | null)?.features
  return Array.isArray(f) ? (f.filter((x) => x && typeof x === 'object') as Record<string, unknown>[]) : []
}

function maptiler(key: string): MapProvider {
  const base = 'https://api.maptiler.com'
  return {
    name: 'maptiler',
    styleUrl: `${base}/maps/streets-v2/style.json?key=${encodeURIComponent(key)}`,
    geocodeUrl(query, focus) {
      const params = new URLSearchParams({ key, country: 'dz', language: 'fr', limit: '5' })
      if (focus) params.set('proximity', `${focus.lng},${focus.lat}`)
      return `${base}/geocoding/${encodeURIComponent(query.trim())}.json?${params}`
    },
    reverseGeocodeUrl({ lat, lng }) {
      return `${base}/geocoding/${lng},${lat}.json?${new URLSearchParams({ key, language: 'fr' })}`
    },
    parseGeocode(json) {
      return features(json).flatMap((f) => {
        const geometry = f.geometry as { coordinates?: unknown } | undefined
        const point = toLatLng(geometry?.coordinates) ?? toLatLng(f.center)
        const label = typeof f.place_name === 'string' ? f.place_name : typeof f.text === 'string' ? f.text : null
        return point && label ? [{ label, ...point }] : []
      })
    },
  }
}

function stadia(key: string): MapProvider {
  return {
    name: 'stadia',
    styleUrl: `https://tiles.stadiamaps.com/styles/alidade_smooth.json?api_key=${encodeURIComponent(key)}`,
    geocodeUrl(query, focus) {
      const params = new URLSearchParams({ text: query.trim(), 'boundary.country': 'DZ', lang: 'fr', size: '5', api_key: key })
      if (focus) {
        params.set('focus.point.lat', String(focus.lat))
        params.set('focus.point.lon', String(focus.lng))
      }
      return `https://api.stadiamaps.com/geocoding/v1/autocomplete?${params}`
    },
    reverseGeocodeUrl({ lat, lng }) {
      const params = new URLSearchParams({ 'point.lat': String(lat), 'point.lon': String(lng), lang: 'fr', size: '1', api_key: key })
      return `https://api.stadiamaps.com/geocoding/v1/reverse?${params}`
    },
    parseGeocode(json) {
      return features(json).flatMap((f) => {
        const point = toLatLng((f.geometry as { coordinates?: unknown } | undefined)?.coordinates)
        const props = (f.properties ?? {}) as { label?: unknown; name?: unknown }
        const label = typeof props.label === 'string' ? props.label : typeof props.name === 'string' ? props.name : null
        return point && label ? [{ label, ...point }] : []
      })
    },
  }
}

/** Fournisseur de carte choisi par NEXT_PUBLIC_MAP_PROVIDER (maptiler par défaut). */
export function getMapProvider(env: Env = publicEnv()): MapProvider {
  const name = env.NEXT_PUBLIC_MAP_PROVIDER || 'maptiler'
  const key = env.NEXT_PUBLIC_MAP_API_KEY
  if (name !== 'maptiler' && name !== 'stadia') {
    throw new Error(`Fournisseur de carte inconnu : ${name} (maptiler ou stadia)`)
  }
  if (!key) throw new Error('Clé de carte manquante : NEXT_PUBLIC_MAP_API_KEY (voir .env.example)')
  return name === 'maptiler' ? maptiler(key) : stadia(key)
}
