'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { DeliveryTracker } from '@/components/map/DeliveryTracker'
import { OrderTimeline } from '@/components/orders/OrderTimeline'
import { useOrderLive, type DriverPosition, type LiveOrder } from '@/hooks/useOrderLive'
import type { UserCard } from '@/lib/queries/user-cards'
import type { LatLng } from '@/lib/types'
import { useT } from '@/components/i18n/LocaleProvider'

type Props = {
  initialOrder: LiveOrder
  shop: (LatLng & { name: string }) | null
  destination: LatLng
  initialPosition: DriverPosition | null
  kind?: 'shop' | 'errand'
  driver?: UserCard
  driverPhone?: string | null
  chatHref?: string
}

/**
 * Suivi en direct pour le client : badge et frise d'étapes, et carte du
 * livreur une fois la commande prise en charge. Quand le statut change, la
 * page serveur est rechargée (code de livraison, etc.).
 */
export function LiveOrderTracking({ initialOrder, shop, destination, initialPosition, kind = 'shop', driver, driverPhone, chatHref }: Props) {
  const t = useT()
  const router = useRouter()
  const { order, driverPosition } = useOrderLive(initialOrder.id, initialOrder, initialPosition)
  const lastStatus = useRef(initialOrder.status)

  useEffect(() => {
    if (order.status === lastStatus.current) return
    lastStatus.current = order.status
    router.refresh()
  }, [order.status, router])

  const showMap = order.status === 'assigned' || order.status === 'picked_up'

  return (
    <section aria-labelledby="suivi" className="flex flex-col gap-3">
      <h2 id="suivi" className={showMap ? 'sr-only' : 'text-lg font-bold'}>
        {t('Suivi')}
      </h2>
      {showMap ? (
        <>
          <DeliveryTracker
            status={order.status}
            shop={shop}
            destination={destination}
            driverPosition={driverPosition}
            kind={kind}
            driver={driver}
            driverPhone={driverPhone}
            chatHref={chatHref}
          />
          <details className="card px-4 py-1.5">
            <summary className="cursor-pointer font-medium">{t('Voir toutes les étapes')}</summary>
            <div className="pt-3 pb-4">
              <OrderTimeline status={order.status} cancelReason={order.cancel_reason} kind={kind} />
            </div>
          </details>
        </>
      ) : (
        <div className="card p-4">
          <OrderTimeline status={order.status} cancelReason={order.cancel_reason} kind={kind} />
        </div>
      )}
    </section>
  )
}
