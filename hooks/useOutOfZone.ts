'use client'

import { useEffect, useState } from 'react'
import { shopsOutOfZone } from '@/lib/orders/delivery-distance'

/** Boutiques du panier qui ne livrent pas à l'adresse choisie. */
export function useOutOfZone(shopIds: string[], to: { lat: number; lng: number } | null): string[] {
  const key = shopIds.length > 0 && to ? JSON.stringify([shopIds, { lat: to.lat, lng: to.lng }]) : null
  const [result, setResult] = useState<{ key: string; ids: string[] } | null>(null)
  useEffect(() => {
    if (!key) return
    let cancelled = false
    const [ids, target] = JSON.parse(key) as [string[], { lat: number; lng: number }]
    shopsOutOfZone(ids, target)
      .then((out) => {
        if (!cancelled) setResult({ key, ids: out })
      })
      .catch(() => {}) // hors ligne : la base refusera à l'envoi
    return () => {
      cancelled = true
    }
  }, [key])
  return result && result.key === key ? result.ids : []
}
