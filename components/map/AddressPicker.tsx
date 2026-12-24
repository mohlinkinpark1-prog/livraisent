'use client'

import { useEffect, useMemo, useState } from 'react'
import { MapView } from '@/components/map/MapView'
import { useGeolocation } from '@/hooks/useGeolocation'
import { defaultCenter } from '@/lib/config'
import { reverseGeocode, searchAddress, type Place } from '@/lib/geo/geocode'
import type { LatLng } from '@/lib/types'
import { useT } from '@/components/i18n/LocaleProvider'

export type AddressValue = { address: string; lat: number; lng: number }

const input =
  'w-full border bg-surface px-4 py-2 text-base'

function pointLabel(p: LatLng): string {
  return `Point choisi sur la carte (${p.lat.toFixed(5)}, ${p.lng.toFixed(5)})`
}

/**
 * Choix de l'adresse de livraison : recherche, « Ma position » ou clic sur la
 * carte. Si la géolocalisation est refusée, la saisie manuelle reste possible.
 */
export function AddressPicker({
  value,
  onChange,
  label = 'Adresse de livraison',
  markerLabel = 'Livraison ici',
  summaryLabel = 'Livraison :',
  collapsibleMap = false,
  mapFirst = false,
}: {
  value: AddressValue | null
  onChange: (v: AddressValue) => void
  /** Nom du champ de recherche (lecteurs d'écran). */
  label?: string
  markerLabel?: string
  /** Libellé devant l'adresse retenue (« Adresse : » pour une boutique). */
  summaryLabel?: string
  /** Carte repliée derrière un bouton : formulaire plus court sur mobile. */
  collapsibleMap?: boolean
  /**
   * Carte d'abord : « Ma position » en grand, la carte toujours visible et la
   * saisie d'adresse repliée (le client ne connaît pas toujours l'adresse exacte).
   */
  mapFirst?: boolean
}) {
  const t = useT()
  const geo = useGeolocation()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [searching, setSearching] = useState(false)
  const [mapOpen, setMapOpen] = useState(mapFirst || !collapsibleMap)
  const [searchOpen, setSearchOpen] = useState(!mapFirst)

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

  // Position refusée : la saisie reste le seul moyen avec la carte
  const showSearch = searchOpen || Boolean(geo.error)
  const visibleResults = query.trim().length >= 3 ? results : []
  const center = value ?? defaultCenter()
  const markers = useMemo(() => (value ? [{ lat: value.lat, lng: value.lng, label: t(markerLabel) }] : []), [value, markerLabel, t])

  return (
    <div className="flex flex-col gap-3">
      {mapFirst && (
        <button type="button" onClick={useMyPosition} disabled={geo.loading} className="btn-ghost min-h-12 w-full text-base font-semibold">
          <PinIcon />
          {geo.loading ? t('Localisation…') : t('Ma position')}
        </button>
      )}
      {showSearch && (
      <div className="flex gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Saisir l'adresse")}
          aria-label={t(label)}
          autoComplete="street-address"
          className={input}
        />
        {!mapFirst && (
          <button
            type="button"
            onClick={useMyPosition}
            disabled={geo.loading}
            className="btn-ghost min-h-12 shrink-0 text-sm"
          >
            {geo.loading ? t('Localisation…') : t('Ma position')}
          </button>
        )}
      </div>
      )}

      {geo.error && (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {t(geo.error)}
        </p>
      )}

      {searching && query.trim().length >= 3 && <p className="text-sm text-zinc-500">{t('Recherche…')}</p>}
      {visibleResults.length > 0 && (
        <ul className="card flex flex-col divide-y divide-zinc-100 overflow-hidden dark:divide-zinc-800">
          {visibleResults.map((place) => (
            <li key={`${place.label}-${place.lat}-${place.lng}`}>
              <button type="button" onClick={() => choose(place)} className="w-full px-3 py-2 text-start text-sm hover:bg-zinc-50 dark:hover:bg-zinc-900">
                {place.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      {mapOpen ? (
        <>
          <MapView center={center} markers={markers} onMapClick={pickPoint} className={collapsibleMap && !mapFirst ? 'h-48' : 'h-64'} />
          <p className="text-xs text-zinc-500">
            {mapFirst ? t('Ou touchez la carte à l’endroit exact.') : t('Touchez la carte pour placer le point de livraison exactement.')}
          </p>
        </>
      ) : (
        <button type="button" onClick={() => setMapOpen(true)} className="self-start text-sm text-link underline">
          {t('Préciser sur la carte')}
        </button>
      )}

      {!showSearch && (
        <button type="button" onClick={() => setSearchOpen(true)} className="self-start text-sm text-link underline">
          {t('Je connais l’adresse, la saisir')}
        </button>
      )}

      {value && (
        <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm text-link">
          {t(summaryLabel)} <bdi>{t(value.address)}</bdi>
        </p>
      )}
    </div>
  )
}

function PinIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  )
}
