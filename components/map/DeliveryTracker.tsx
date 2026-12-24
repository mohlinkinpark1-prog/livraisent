'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { MapView } from '@/components/map/MapView'
import { formatAccuracy, isApproximate } from '@/lib/geo/accuracy'
import type { DriverPosition } from '@/hooks/useOrderLive'
import { formatDuration, getRoute, type RouteResult } from '@/lib/geo/route'
import type { LatLng, OrderStatus } from '@/lib/types'
import { useT } from '@/components/i18n/LocaleProvider'

const STALE_MS = 2 * 60_000
const ETA_REFRESH_MS = 30_000

/** « En direct » si la position a moins de 2 min, sinon « Position il y a X min ». */
export function freshness(updatedAt: string, now: Date): { live: boolean; label: string; minutes: number } {
  const age = now.getTime() - new Date(updatedAt).getTime()
  if (age < STALE_MS) return { live: true, label: 'En direct', minutes: 0 }
  const min = Math.round(age / 60_000)
  return { live: false, label: min < 60 ? `Position il y a ${min} min` : 'Position il y a plus d’une heure', minutes: min }
}

function useNow(everyMs: number): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), everyMs)
    return () => clearInterval(t)
  }, [everyMs])
  return now
}

type Props = {
  status: OrderStatus
  shop: (LatLng & { name: string }) | null
  destination: LatLng
  driverPosition: DriverPosition | null
  kind?: 'shop' | 'errand'
}

/** Carte du suivi : boutique, adresse de livraison et livreur, avec l'heure d'arrivée estimée. */
export function DeliveryTracker({ status, shop, destination, driverPosition, kind = 'shop' }: Props) {
  const t = useT()
  const now = useNow(15_000)
  const [route, setRoute] = useState<RouteResult | null>(null)
  const positionRef = useRef(driverPosition)
  useEffect(() => {
    positionRef.current = driverPosition
  }, [driverPosition])

  const onTheWay = status === 'assigned' || status === 'picked_up'
  // Avant récupération le livreur va à la boutique ; ensuite chez le client
  const next: LatLng = status === 'assigned' && shop ? shop : destination
  const nextLat = next.lat
  const nextLng = next.lng
  const hasPosition = driverPosition !== null

  useEffect(() => {
    if (!onTheWay || !hasPosition) return
    let cancelled = false
    const refresh = async () => {
      const from = positionRef.current
      if (!from) return
      const r = await getRoute(from, { lat: nextLat, lng: nextLng })
      if (!cancelled && r) setRoute(r)
    }
    void refresh()
    const t = setInterval(refresh, ETA_REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(t)
    }
  }, [onTheWay, hasPosition, nextLat, nextLng])

  const markers = useMemo(() => {
    const list = [{ ...destination, label: t('Adresse de livraison'), color: '#1d4ed8' }]
    if (shop) list.push({ lat: shop.lat, lng: shop.lng, label: shop.name, color: '#15803d' })
    if (driverPosition && onTheWay) {
      const label = isApproximate(driverPosition.accuracyM) ? t('Livreur (position approximative)') : t('Livreur')
      list.push({ lat: driverPosition.lat, lng: driverPosition.lng, label, color: '#ea580c' })
    }
    return list
  }, [destination, shop, driverPosition, onTheWay, t])

  const fresh = driverPosition ? freshness(driverPosition.updatedAt, now) : null
  const approximate = isApproximate(driverPosition?.accuracyM)

  return (
    <div className="flex flex-col gap-2">
      {onTheWay && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          {fresh ? (
            <span
              role="status"
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 font-medium ${
                fresh.live ? 'bg-brand-soft text-link' : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              <span aria-hidden className={`h-2 w-2 rounded-full ${fresh.live ? 'animate-pulse bg-current' : 'bg-zinc-500'}`} />
              {fresh.live ? t('En direct') : fresh.minutes < 60 ? t('Position il y a {n} min', { n: fresh.minutes }) : t('Position il y a plus d’une heure')}
            </span>
          ) : (
            <span className="text-zinc-500">{t('En attente de la position du livreur…')}</span>
          )}
          {approximate && driverPosition?.accuracyM && (
            <span role="note" className="rounded-full bg-amber-100 px-3 py-1 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
              {t('Position approximative du livreur ({accuracy})', { accuracy: formatAccuracy(driverPosition.accuracyM, t) })}
            </span>
          )}
          {route && fresh?.live && !approximate && (
            <span>
              {t(status === 'assigned' ? (kind === 'errand' ? 'Arrivée au départ' : 'Arrivée à la boutique') : kind === 'errand' ? 'Arrivée à destination' : 'Arrivée chez vous')}{' '}
              {t('dans environ')}{' '}
              <strong>{formatDuration(route.durationSeconds, t)}</strong>
            </span>
          )}
        </div>
      )}
      <MapView
        center={driverPosition && onTheWay ? driverPosition : destination}
        markers={markers}
        route={onTheWay && fresh?.live && !approximate ? (route?.geometry ?? null) : null}
        className="h-64 sm:h-80"
      />
    </div>
  )
}
