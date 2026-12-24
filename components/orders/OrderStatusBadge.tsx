'use client'

import type { OrderStatus } from '@/lib/types'
import { useT } from '@/components/i18n/LocaleProvider'

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'En attente de la boutique',
  accepted: 'Acceptée',
  ready: 'Prête',
  assigned: 'Livreur en route',
  picked_up: 'Récupérée',
  delivered: 'Livrée',
  failed: 'Livraison impossible',
  cancelled: 'Annulée',
}

const TONES: Record<OrderStatus, string> = {
  pending: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  accepted: 'bg-brand-soft text-link',
  ready: 'bg-brand-soft text-link',
  assigned: 'bg-accent-soft text-accent-ink',
  picked_up: 'bg-accent-soft text-accent-ink',
  delivered: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  failed: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
  cancelled: 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200',
}

export function OrderStatusBadge({ status, kind = 'shop' }: { status: OrderStatus; kind?: 'shop' | 'errand' }) {
  const t = useT()
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[0.8125rem] font-semibold ${TONES[status]}`}>
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      {t(kind === 'errand' && status === 'ready' ? 'Recherche d’un livreur' : STATUS_LABELS[status])}
    </span>
  )
}
