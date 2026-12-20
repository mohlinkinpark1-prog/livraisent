'use client'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import type { OrderStatus } from '@/lib/types'

export type LiveOrder = {
  id: string
  status: OrderStatus
  driver_id: string | null
  cancel_reason: string | null
}

export type DriverPosition = { lat: number; lng: number; updatedAt: string }

/**
 * Commande en direct : s'abonne (Supabase Realtime, filtré par la RLS de la
 * personne connectée) aux changements de la commande et à la position du
 * livreur. Se désabonne au démontage.
 */
export function useOrderLive<T extends LiveOrder>(
  orderId: string,
  initialOrder: T,
  initialPosition: DriverPosition | null = null,
): { order: T; driverPosition: DriverPosition | null } {
  const [order, setOrder] = useState<T>(initialOrder)
  const [driverPosition, setDriverPosition] = useState<DriverPosition | null>(initialPosition)

  useEffect(() => {
    const supabase = createBrowserClient()
    const channel = supabase
      .channel(`order:${orderId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${orderId}` }, (payload) => {
        setOrder((prev) => ({ ...prev, ...(payload.new as Partial<T>) }))
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'order_tracking', filter: `order_id=eq.${orderId}` },
        (payload) => {
          const row = payload.new as { lat?: number; lng?: number; updated_at?: string }
          if (typeof row?.lat === 'number' && typeof row?.lng === 'number') {
            setDriverPosition({ lat: row.lat, lng: row.lng, updatedAt: row.updated_at ?? new Date().toISOString() })
          }
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [orderId])

  return { order, driverPosition }
}
