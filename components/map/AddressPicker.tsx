'use client'

import { useEffect, useMemo, useState } from 'react'
import { MapView } from '@/components/map/MapView'
import { useGeolocation } from '@/hooks/useGeolocation'
import { defaultCenter } from '@/lib/config'
import { reverseGeocode, searchAddress, type Place } from '@/lib/geo/geocode'
import type { LatLng } from '@/lib/types'

export type AddressValue = { address: string; lat: number; lng: number }

const input =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900'

function pointLabel(p: LatLng): string {
  return `Point choisi sur la carte (${p.lat.toFixed(5)}, ${p.lng.toFixed(5)})`
}

/**
 * Choix de l'adresse de livraison : recherche, « Ma position » ou clic sur la
 * carte. Si la géolocalisation est refusée, la saisie manuelle reste possible.
 */
export function AddressPicker({ value, onChange }: { value: AddressValue | null; onChange: (v: AddressValue) => void }) {
  const geo = useGeolocation()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [searching, setSearching] = useState(false)

  // Recherche avec un délai de 300 ms ; une réponse périmée est ignorée
  useEffect(() => {
    if (query.trim().length < 3) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setSearching(true)
      const places = await searchAddress(query, value ?? undefined, controller.signal)
      if (!controller.signal.aborted) {
        setResults(places)
        setSearching(false)
      }
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, value])

  async function pickPoint(p: LatLng) {
    onChange({ address: pointLabel(p), lat: p.lat, lng: p.lng })
    const label = await reverseGeocode(p)
    if (label) onChange({ address: label, lat: p.lat, lng: p.lng })
  }

  async function useMyPosition() {
    const p = await geo.request()
    if (p) await pickPoint(p)
  }

  function choose(place: Place) {
    onChange({ address: place.label, lat: place.lat, lng: place.lng })
    setQuery('')
    setResults([])
  }

  const visibleResults = query.trim().length >= 3 ? results : []
  const center = value ?? defaultCenter()
  const markers = useMemo(() => (value ? [{ lat: value.lat, lng: value.lng, label: 'Livraison ici' }] : []), [value])

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Saisir l'adresse"
          aria-label="Adresse de livraison"
          autoComplete="street-address"
          className={input}
        />
        <button
          type="button"
          onClick={useMyPosition}
          disabled={geo.loading}
          className="shrink-0 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:border-emerald-600 disabled:opacity-60 dark:border-zinc-700"
        >
          {geo.loading ? 'Localisation…' : 'Ma position'}
        </button>
      </div>

      {geo.error && (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {geo.error}
        </p>
      )}

      {searching && query.trim().length >= 3 && <p className="text-sm text-zinc-500">Recherche…</p>}
      {visibleResults.length > 0 && (
        <ul className="flex flex-col divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {visibleResults.map((place) => (
            <li key={`${place.label}-${place.lat}-${place.lng}`}>
              <button type="button" onClick={() => choose(place)} className="w-full px-3 py-2 text-left text-sm hover:bg-zinc-50 dark:hover:bg-zinc-900">
                {place.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      <MapView center={center} markers={markers} onMapClick={pickPoint} className="h-64" />
      <p className="text-xs text-zinc-500">Touchez la carte pour placer le point de livraison exactement.</p>

      {value && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
          Livraison : {value.address}
        </p>
      )}
    </div>
  )
}
