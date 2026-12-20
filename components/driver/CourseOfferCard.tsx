'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { acceptCourse } from '@/app/actions/driver'
import { errorBox, primaryButton } from '@/components/shop/boutique-ui'
import { formatKm } from '@/lib/geo/distance'
import { formatDzd } from '@/lib/money'
import type { CourseOffer } from '@/lib/queries/courses'

/** Une course prête : gain, trajet, argent à encaisser, bouton Accepter. */
export function CourseOfferCard({ offer, disabled }: { offer: CourseOffer; disabled?: boolean }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <header className="flex items-baseline justify-between gap-2">
        <p className="text-2xl font-semibold tabular-nums text-link">{formatDzd(offer.driver_amount_dzd)}</p>
        <p className="text-sm text-zinc-500">
          {offer.tripKm !== null ? `trajet ${formatKm(offer.tripKm)}` : ''}
        </p>
      </header>

      <ol className="flex flex-col gap-2 text-sm">
        <li>
          <span className="font-medium">Retrait : {offer.shop?.name ?? 'Boutique'}</span>
          {offer.toShopKm !== null && <span className="text-zinc-500"> · à {formatKm(offer.toShopKm)} de vous</span>}
          <br />
          <span className="text-zinc-600 dark:text-zinc-400">{offer.shop?.address}</span>
        </li>
        <li>
          <span className="font-medium">Livraison</span>
          <br />
          <span className="text-zinc-600 dark:text-zinc-400">{offer.delivery_address}</span>
        </li>
      </ol>

      <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm">
        Encaisser {formatDzd(offer.total_dzd)} auprès du client · remettre {formatDzd(offer.shop_amount_dzd)} à la boutique
      </p>

      {error && (
        <p role="alert" className={errorBox}>
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={pending || disabled}
        onClick={() => {
          setError(null)
          startTransition(async () => {
            const result = await acceptCourse(offer.id)
            if (result.ok) router.push(`/livreur/course/${offer.id}`)
            else {
              setError(result.error)
              router.refresh()
            }
          })
        }}
        className={`${primaryButton} min-h-12 text-lg`}
      >
        {pending ? 'Acceptation…' : 'Accepter la course'}
      </button>
    </article>
  )
}
