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
  accepted: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  ready: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  assigned: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200',
  picked_up: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200',
  delivered: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  failed: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
  cancelled: 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200',
}

export function OrderStatusBadge({ status, kind = 'shop' }: { status: OrderStatus; kind?: 'shop' | 'errand' }) {
  const t = useT()
  return (
    <span className={`inline-block rounded-full px-3 py-1 text-xs font-medium ${TONES[status]}`}>
      {t(kind === 'errand' && status === 'ready' ? 'Recherche d’un livreur' : STATUS_LABELS[status])}
    </span>
  )
}
