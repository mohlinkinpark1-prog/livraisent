'use client'

import { useCallback, useState } from 'react'
import type { LatLng } from '@/lib/types'

const MESSAGES: Record<number, string> = {
  1: 'Géolocalisation refusée : saisissez votre adresse ou touchez la carte.',
  2: 'Position indisponible : saisissez votre adresse ou touchez la carte.',
  3: 'La position met trop de temps à arriver : saisissez votre adresse ou touchez la carte.',
}
const UNSUPPORTED = 'Géolocalisation indisponible sur cet appareil : saisissez votre adresse ou touchez la carte.'

/** Position ponctuelle du téléphone. request() ne lève jamais : null + message en cas d'échec. */
export function useGeolocation(): {
  position: LatLng | null
  error: string | null
  loading: boolean
  request: () => Promise<LatLng | null>
} {
  const [position, setPosition] = useState<LatLng | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const request = useCallback(() => {
    setError(null)
    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined
    if (!geo?.getCurrentPosition) {
      setError(UNSUPPORTED)
      return Promise.resolve(null)
    }
    setLoading(true)
    return new Promise<LatLng | null>((resolve) => {
      geo.getCurrentPosition(
        (pos) => {
          const p = { lat: pos.coords.latitude, lng: pos.coords.longitude }
          setPosition(p)
          setLoading(false)
          resolve(p)
        },
        (err) => {
          setError(MESSAGES[err.code] ?? MESSAGES[2])
          setLoading(false)
          resolve(null)
        },
        { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
      )
    })
  }, [])

  return { position, error, loading, request }
}
