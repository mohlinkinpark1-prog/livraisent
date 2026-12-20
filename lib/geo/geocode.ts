import type { LatLng } from '@/lib/types'
import { getMapProvider, type Place } from './provider'

export type { Place }

async function fetchJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

/** Recherche d'adresses en Algérie. Ne lève jamais : [] si erreur réseau. */
export async function searchAddress(query: string, focus?: LatLng, signal?: AbortSignal): Promise<Place[]> {
  if (query.trim().length < 3) return []
  try {
    const provider = getMapProvider()
    return provider.parseGeocode(await fetchJson(provider.geocodeUrl(query, focus), signal))
  } catch {
    return []
  }
}

/** Libellé de l'adresse la plus proche d'un point, ou null. Ne lève jamais. */
export async function reverseGeocode(point: LatLng, signal?: AbortSignal): Promise<string | null> {
  try {
    const provider = getMapProvider()
    return provider.parseGeocode(await fetchJson(provider.reverseGeocodeUrl(point), signal))[0]?.label ?? null
  } catch {
    return null
  }
}
