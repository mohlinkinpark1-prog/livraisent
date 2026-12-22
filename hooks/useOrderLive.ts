'use client'

import { useEffect, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { onResumeOrEvery } from '@/lib/live/catch-up'
import { isTerminal } from '@/lib/orders/state-machine'
import { createBrowserClient } from '@/lib/supabase/client'
import { authRealtime } from '@/lib/supabase/realtime'
import type { OrderStatus } from '@/lib/types'

export type LiveOrder = {
  id: string
  status: OrderStatus
  driver_id: string | null
  cancel_reason: string | null
}

export type DriverPosition = { lat: number; lng: number; updatedAt: string; accuracyM?: number | null }

/** Relecture de secours pendant une commande en cours, si le direct ne dit rien. */
const RECHECK_MS = 20_000

/**
 * Commande en direct : s'abonne (Supabase Realtime, filtré par la RLS de la
 * personne connectée) aux changements de la commande et à la position du
 * livreur. Se désabonne au démontage.
 *
 * Le direct peut rater un changement : la commande est aussi relue à chaque
 * (re)connexion, au retour sur l'app et du réseau, et toutes les 20 s tant
 * qu'elle est en cours.
 */
export function useOrderLive<T extends LiveOrder>(
  orderId: string,
  initialOrder: T,
  initialPosition: DriverPosition | null = null,
): { order: T; driverPosition: DriverPosition | null } {
  const recheckRef = useRef<(() => void) | null>(null)
  const [order, setOrder] = useState<T>(initialOrder)
  const [driverPosition, setDriverPosition] = useState<DriverPosition | null>(initialPosition)

  // Page serveur rechargée avec du nouveau : elle l'emporte sur l'état local
  const [seen, setSeen] = useState(initialOrder)
  if (
    initialOrder.status !== seen.status ||
    initialOrder.driver_id !== seen.driver_id ||
    initialOrder.cancel_reason !== seen.cancel_reason
  ) {
    setSeen(initialOrder)
    setOrder((prev) => ({ ...prev, ...initialOrder }))
  }

  // Course rendue ou reprise par un autre : l'ancienne position ne vaut plus rien
  const [positionOf, setPositionOf] = useState(order.driver_id)
  if (order.driver_id !== positionOf) {
    setPositionOf(order.driver_id)
    if (positionOf !== null) setDriverPosition(null)
  }

  const finished = isTerminal(order.status)
  useEffect(() => {
    if (finished) return
    const supabase = createBrowserClient()
    let cancelled = false
    const recheck = async () => {
      const { data } = await supabase.from('orders').select('id, status, driver_id, cancel_reason').eq('id', orderId).maybeSingle()
      if (!cancelled && data) setOrder((prev) => ({ ...prev, ...(data as Partial<T>) }))
    }
    recheckRef.current = () => void recheck()
    const stop = onResumeOrEvery(() => void recheck(), RECHECK_MS)
    return () => {
      cancelled = true
      recheckRef.current = null
      stop()
    }
  }, [orderId, finished])

  useEffect(() => {
    const supabase = createBrowserClient()
    let channel: RealtimeChannel | null = null
    let cancelled = false
    void authRealtime(supabase).then(() => {
      if (cancelled) return
      channel = supabase
      .channel(`order:${orderId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${orderId}` }, (payload) => {
        setOrder((prev) => ({ ...prev, ...(payload.new as Partial<T>) }))
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'order_tracking', filter: `order_id=eq.${orderId}` },
        (payload) => {
          const row = payload.new as { lat?: number; lng?: number; updated_at?: string; accuracy_m?: number | null }
          if (typeof row?.lat === 'number' && typeof row?.lng === 'number') {
            setDriverPosition({
              lat: row.lat,
              lng: row.lng,
              updatedAt: row.updated_at ?? new Date().toISOString(),
              accuracyM: row.accuracy_m ?? null,
            })
          }
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') recheckRef.current?.()
      })
    })
    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [orderId])

  return { order, driverPosition }
}
