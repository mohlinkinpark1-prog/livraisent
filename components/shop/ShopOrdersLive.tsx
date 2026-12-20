'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'

/**
 * Tient la liste des commandes de la boutique à jour en direct : nouvelle
 * commande, livreur qui la prend, livraison. Recharge la page serveur
 * (regroupée sur 1 s si plusieurs changements arrivent ensemble).
 */
export function ShopOrdersLive({ shopId }: { shopId: string }) {
  const router = useRouter()
  const [connected, setConnected] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const supabase = createBrowserClient()
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => router.refresh(), 1_000)
    }
    const channel = supabase
      .channel(`shop-orders:${shopId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `shop_id=eq.${shopId}` }, (payload) => {
        if (payload.eventType === 'INSERT' && 'Notification' in window && Notification.permission === 'granted') {
          new Notification('Nouvelle commande', { body: 'Une commande attend votre réponse.' })
        }
        refresh()
      })
      .subscribe((status) => setConnected(status === 'SUBSCRIBED'))
    return () => {
      if (timer.current) clearTimeout(timer.current)
      void supabase.removeChannel(channel)
    }
  }, [shopId, router])

  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-zinc-500">
      <span aria-hidden className={`h-2 w-2 rounded-full ${connected ? 'animate-pulse bg-accent' : 'bg-zinc-400'}`} />
      {connected ? 'Mise à jour en direct' : 'Connexion au direct…'}
    </span>
  )
}
