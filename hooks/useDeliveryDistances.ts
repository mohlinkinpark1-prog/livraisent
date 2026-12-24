'use client'

import { useEffect, useState } from 'react'
import { deliveryDistances, type DeliveryOrigin } from '@/lib/orders/delivery-distance'

/** Km de chaque départ jusqu'à l'adresse choisie ; null tant qu'ils ne sont pas connus. */
export function useDeliveryDistances(from: DeliveryOrigin[] | null, to: { lat: number; lng: number } | null): Array<number | null> {
  const key = from && to ? JSON.stringify([from, { lat: to.lat, lng: to.lng }]) : null
  const [result, setResult] = useState<{ key: string; km: Array<number | null> } | null>(null)

  useEffect(() => {
    if (!key) return
    let cancelled = false
    const [origins, target] = JSON.parse(key) as [DeliveryOrigin[], { lat: number; lng: number }]
    deliveryDistances(origins, target)
      .then((km) => {
        if (!cancelled) setResult({ key, km })
      })
      .catch(() => {}) // hors ligne : on garde le prix de départ
    return () => {
      cancelled = true
    }
  }, [key])

  return result && result.key === key ? result.km : []
}
