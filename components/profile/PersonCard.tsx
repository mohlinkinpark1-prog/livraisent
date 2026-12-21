'use client'

import { useT } from '@/components/i18n/LocaleProvider'
import { formatDeliveries, formatRating, type UserCard } from '@/lib/queries/user-cards'

type Props = {
  card: UserCard | undefined
  /** Texte si la fiche manque (ex. « Un livreur »). */
  fallback: string
  compact?: boolean
}

/** Fiche publique : initiale, prénom, note, nombre de courses et véhicule. */
export function PersonCard({ card, fallback, compact = false }: Props) {
  const t = useT()
  const name = card?.first_name ?? fallback
  const initial = (card?.first_name ?? fallback).trim().charAt(0).toUpperCase() || '?'
  return (
    <div className="flex items-center gap-3" data-testid="person-card">
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center rounded-full bg-brand-soft font-semibold text-link ${compact ? 'size-9 text-base' : 'size-12 text-xl'}`}
      >
        {initial}
      </span>
      <span className="flex flex-col text-sm">
        <span className="font-medium">
          {name}
          {card?.vehicle_type && <span className="font-normal text-zinc-500"> · {t(card.vehicle_type)}</span>}
        </span>
        {card && (
          <span className="text-zinc-600 dark:text-zinc-400">
            {formatRating(card, t)} · {formatDeliveries(card, t)}
          </span>
        )}
      </span>
    </div>
  )
}
