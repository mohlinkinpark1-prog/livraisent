'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { MapView } from '@/components/map/MapView'
import { formatAccuracy, isApproximate } from '@/lib/geo/accuracy'
import type { DriverPosition } from '@/hooks/useOrderLive'
import { formatDuration, getRoute, type RouteResult } from '@/lib/geo/route'
import type { LatLng, OrderStatus } from '@/lib/types'
import { orderSteps } from '@/components/orders/OrderTimeline'
import { remainingRoute } from '@/lib/geo/movement'
import type { MapMarker } from '@/lib/geo/map-markers'
import { formatRating, type UserCard } from '@/lib/queries/user-cards'
import { MessageCircle, Phone } from 'lucide-react'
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
  /** Fiche publique du livreur. */
  driver?: UserCard
  /** Son numéro, donné au client pendant la course seulement (0044). */
  driverPhone?: string | null
  /** Lien vers la conversation, plus bas sur la page. */
  chatHref?: string
}

/** Suivi en direct : grande carte, et panneau avec l'arrivée estimée, l'étape et le livreur. */
export function DeliveryTracker({ status, shop, destination, driverPosition, kind = 'shop', driver, driverPhone, chatHref }: Props) {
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

  const errand = kind === 'errand'
  const markers = useMemo(() => {
    const list: MapMarker[] = [{ ...destination, id: 'home', icon: 'home', label: t('Adresse de livraison'), caption: t(errand ? 'Arrivée' : 'Chez vous') }]
    if (shop) list.push({ lat: shop.lat, lng: shop.lng, id: 'shop', icon: 'shop', label: t(shop.name), caption: t(shop.name) })
    if (driverPosition && onTheWay) {
      const label = isApproximate(driverPosition.accuracyM) ? t('Livreur (position approximative)') : t('Livreur')
      list.push({ lat: driverPosition.lat, lng: driverPosition.lng, id: 'driver', icon: 'driver', label })
    }
    return list
  }, [destination, shop, driverPosition, onTheWay, errand, t])

  const fresh = driverPosition ? freshness(driverPosition.updatedAt, now) : null
  const approximate = isApproximate(driverPosition?.accuracyM)
  // Le livreur et sa prochaine étape ; une position fausse de 40 km ne doit pas dézoomer la carte
  const fit = useMemo(
    () =>
      onTheWay && driverPosition && !approximate
        ? [{ lat: driverPosition.lat, lng: driverPosition.lng }, { lat: nextLat, lng: nextLng }]
        : [destination, ...(shop ? [{ lat: shop.lat, lng: shop.lng }] : [])],
    [onTheWay, driverPosition, approximate, nextLat, nextLng, destination, shop],
  )
  const live = onTheWay && Boolean(fresh?.live) && !approximate
  const line = useMemo(
    () => (live && route && driverPosition ? remainingRoute(route.geometry, driverPosition) : null),
    [live, route, driverPosition],
  )
  const { steps, current } = orderSteps(status, kind)
  const name = driver?.first_name ?? t('Votre livreur')
  const sentence =
    status === 'assigned'
      ? errand ? '{name} va chercher votre colis' : '{name} va chercher votre commande'
      : errand ? '{name} apporte votre colis' : '{name} apporte votre commande'

  return (
    <div className="-mx-4 sm:mx-0">
      <MapView
        center={destination}
        markers={markers}
        route={line}
        fit={fit}
        className="map-under-panel h-[48svh] min-h-72 rounded-none! sm:rounded-3xl!"
      />
      <div className="relative z-10 -mt-6 flex flex-col gap-3 rounded-t-3xl bg-card p-4 pb-5 shadow-[0_-8px_20px_rgb(0_0_0/0.12)] sm:rounded-3xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {route && live ? (
            <p>
              <span className="block text-sm text-zinc-500">
                {t(status === 'assigned' ? (errand ? 'Arrivée au départ' : 'Arrivée à la boutique') : errand ? 'Arrivée à destination' : 'Arrivée chez vous')}{' '}
                {t('dans environ')}
              </span>
              <strong className="block text-4xl leading-tight font-extrabold tabular-nums">{formatDuration(route.durationSeconds, t)}</strong>
            </p>
          ) : (
            onTheWay && !fresh && <p className="text-zinc-500">{t('En attente de la position du livreur…')}</p>
          )}
          {onTheWay && fresh && (
            <span
              role="status"
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${
                fresh.live ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              <span aria-hidden className={`h-2 w-2 rounded-full ${fresh.live ? 'animate-pulse bg-green-600 motion-reduce:animate-none' : 'bg-zinc-500'}`} />
              {fresh.live ? t('En direct') : fresh.minutes < 60 ? t('Position il y a {n} min', { n: fresh.minutes }) : t('Position il y a plus d’une heure')}
            </span>
          )}
        </div>
        {onTheWay && approximate && driverPosition?.accuracyM && (
          <p role="note" className="rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            {t('Position approximative du livreur ({accuracy})', { accuracy: formatAccuracy(driverPosition.accuracyM, t) })}
          </p>
        )}
        <div>
          <div aria-hidden className="flex gap-1.5">
            {steps.map((step, i) => (
              <span key={step.status} className={`h-2 flex-1 rounded-full ${i < current ? 'bg-link' : i === current ? 'bg-accent' : 'bg-zinc-300 dark:bg-zinc-700'}`} />
            ))}
          </div>
          {onTheWay && <p className="mt-3 text-lg leading-snug font-bold">{t(sentence, { name })}</p>}
        </div>
        {onTheWay && (
          <div className="flex items-center gap-3 rounded-2xl bg-brand-soft p-3">
            <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-lg font-bold text-brand-fg">
              {name.trim().charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1 text-sm">
              <span className="block truncate font-bold">
                <bdi>{name}</bdi>
                {driver?.vehicle_type && <span className="font-normal text-zinc-500"> · {t(driver.vehicle_type)}</span>}
              </span>
              {driver && <span className="block text-zinc-600 dark:text-zinc-400">{formatRating(driver, t)}</span>}
            </span>
            {chatHref && (
              <a href={chatHref} aria-label={t('Écrire au livreur')} className="grid size-12 shrink-0 place-items-center rounded-full bg-card text-link shadow-soft">
                <MessageCircle aria-hidden className="h-5 w-5" />
              </a>
            )}
            {driverPhone && (
              <a href={`tel:${driverPhone}`} aria-label={t('Appeler le livreur')} className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-accent-fg">
                <Phone aria-hidden className="h-5 w-5" />
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
