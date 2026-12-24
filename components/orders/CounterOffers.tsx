'use client'

import { Check, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { acceptCounterOffer, declineCounterOffer } from '@/app/actions/counter-offers'
import { loadUserCards } from '@/app/actions/ratings'
import { PersonCard } from '@/components/profile/PersonCard'
import { formatDzd } from '@/lib/money'
import type { CounterOffer } from '@/lib/queries/counter-offers'
import type { UserCard } from '@/lib/queries/user-cards'
import { createBrowserClient } from '@/lib/supabase/client'
import { authRealtime } from '@/lib/supabase/realtime'
import { useT } from '@/components/i18n/LocaleProvider'

type Props = {
  orderId: string
  subtotalDzd: number
  proposedFeeDzd: number
  /** Réduction d'un code promo, au plus le prix de la livraison. */
  discountDzd?: number
  initialOffers: CounterOffer[]
  /** Fiches des livreurs (prénom, note, courses, véhicule), par id. */
  initialCards?: Record<string, UserCard>
}

/** Applique un changement Realtime à la liste des offres en attente (fonction pure, testée). */
export function applyOfferChange(list: CounterOffer[], row: CounterOffer): CounterOffer[] {
  const others = list.filter((o) => o.id !== row.id)
  const next = row.status === 'pending' ? [...others, row] : others
  return next.sort((a, b) => a.fee_dzd - b.fee_dzd)
}

/**
 * Contre-offres des livreurs, en direct : le client accepte (la course part
 * avec ce livreur au nouveau prix) ou refuse.
 */
export function CounterOffers({ orderId, subtotalDzd, proposedFeeDzd, discountDzd = 0, initialOffers, initialCards = {} }: Props) {
  const t = useT()
  const router = useRouter()
  const [offers, setOffers] = useState(initialOffers)
  const [loadedCards, setLoadedCards] = useState<Record<string, UserCard>>({})
  const cards = { ...initialCards, ...loadedCards }
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  // Page rechargée avec d'autres offres (arrivées pendant une coupure du direct)
  const serverKey = initialOffers.map((o) => `${o.id}:${o.fee_dzd}`).join(',')
  const [seenKey, setSeenKey] = useState(serverKey)
  if (serverKey !== seenKey) {
    setSeenKey(serverKey)
    setOffers(initialOffers)
  }

  useEffect(() => {
    const supabase = createBrowserClient()
    let channel: RealtimeChannel | null = null
    let cancelled = false
    void authRealtime(supabase).then(() => {
      if (cancelled) return
      channel = supabase
        .channel(`counter-offers:${orderId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'fee_counter_offers', filter: `order_id=eq.${orderId}` },
          (payload) => {
            const row = payload.new as CounterOffer | undefined
            if (row?.id) setOffers((list) => applyOfferChange(list, row))
          },
        )
        .subscribe()
    })
    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [orderId])

  // Fiche d'un livreur dont l'offre arrive en direct
  const missing = offers.map((o) => o.driver_id).filter((id) => !(id in cards))
  const missingKey = missing.join(',')
  useEffect(() => {
    if (!missingKey) return
    let cancelled = false
    void loadUserCards(missingKey.split(',')).then((loaded) => {
      if (!cancelled) setLoadedCards((c) => ({ ...c, ...loaded }))
    })
    return () => {
      cancelled = true
    }
  }, [missingKey])

  if (offers.length === 0) {
    return (
      <p className="text-sm text-zinc-500">
        {t('Vous proposez {fee} pour la livraison.', { fee: formatDzd(proposedFeeDzd, t) })}
      </p>
    )
  }

  const act = (fn: typeof acceptCounterOffer, id: string) => {
    setError(null)
    startTransition(async () => {
      const result = await fn(id, orderId)
      if (result.ok) {
        setOffers((list) => list.filter((o) => o.id !== id))
        router.refresh()
      } else {
        setError(result.error)
        router.refresh()
      }
    })
  }

  return (
    <section aria-labelledby="contre-offres" className="flex flex-col gap-2 card p-4">
      <h2 id="contre-offres" className="text-lg font-bold">
        {t('Des livreurs proposent un autre prix')}
      </h2>
      <p className="text-sm text-zinc-500">{t('Vous aviez proposé {fee}.', { fee: formatDzd(proposedFeeDzd, t) })}</p>
      <ul className="flex flex-col gap-2">
        {offers.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-2 dark:border-zinc-800">
            <span className="flex flex-col gap-1">
              <PersonCard card={cards[o.driver_id]} fallback={t('Un livreur')} compact />
              <span>
                {t('Livraison à')} <strong className="tabular-nums">{formatDzd(o.fee_dzd, t)}</strong>
                <span className="text-sm text-zinc-500"> · {t('total')} {formatDzd(subtotalDzd + o.fee_dzd - Math.min(discountDzd, o.fee_dzd), t)}</span>
              </span>
            </span>
            <span className="flex gap-2">
              <button type="button" disabled={pending} onClick={() => act(acceptCounterOffer, o.id)} className="btn-primary min-h-11">
                <Check aria-hidden className="h-4 w-4" />
                {t('Accepter')}
              </button>
              <button type="button" disabled={pending} onClick={() => act(declineCounterOffer, o.id)} className="btn-ghost min-h-11">
                <X aria-hidden className="h-4 w-4" />
                {t('Refuser')}
              </button>
            </span>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {t(error)}
        </p>
      )}
    </section>
  )
}
