import Link from 'next/link'
import { OrderStatusBadge } from '@/components/orders/OrderStatusBadge'
import { formatDzd } from '@/lib/money'
import { formatWhen, type HistoryEntry } from '@/lib/queries/history'

type Props = {
  entries: HistoryEntry[]
  /** Lien de chaque ligne (page de la commande ou de la course). */
  hrefFor: (e: HistoryEntry) => string
  /** Montant affiché : total payé (client) ou part du livreur. */
  amount: 'total' | 'driver'
}

/** Liste de commandes passées : boutique ou colis, date, statut, montant. */
export function HistoryList({ entries, hrefFor, amount }: Props) {
  return (
    <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">
      {entries.map((e) => (
        <li key={e.id}>
          <Link href={hrefFor(e)} className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-brand-soft/50">
            <span className="flex flex-col text-sm">
              <span className="font-medium">{e.kind === 'errand' ? `Colis : ${e.item_description ?? 'livraison libre'}` : (e.shop?.name ?? 'Boutique')}</span>
              <span className="text-zinc-500">
                {formatWhen(e.created_at)} · {e.delivery_address}
              </span>
            </span>
            <span className="flex items-center gap-3">
              <span className="font-semibold tabular-nums">{formatDzd(amount === 'total' ? e.total_dzd : e.driver_amount_dzd)}</span>
              <OrderStatusBadge status={e.status} kind={e.kind} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
