import Link from 'next/link'
import { OrderStatusBadge } from '@/components/orders/OrderStatusBadge'
import { dateLocale, translator, type Locale, type T } from '@/lib/i18n/core'
import { earningOf } from '@/lib/driver/earnings'
import { formatDzd } from '@/lib/money'
import { formatWhen, type HistoryEntry } from '@/lib/queries/history'

type Props = {
  entries: HistoryEntry[]
  /** Lien de chaque ligne (page de la commande ou de la course). */
  hrefFor: (e: HistoryEntry) => string
  /** Montant affiché : total payé (client) ou gain du livreur (hors achats remboursés). */
  amount: 'total' | 'driver'
  /** Langue de la page (français par défaut). */
  locale?: Locale
}

/** Liste de commandes passées : boutique ou colis, date, statut, montant. */
export function HistoryList({ entries, hrefFor, amount, locale = 'fr' }: Props) {
  const t: T = translator(locale)
  return (
    <ul className="card divide-y divide-line overflow-hidden">
      {entries.map((e) => (
        <li key={e.id}>
          <Link href={hrefFor(e)} className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-brand-soft/50">
            <span className="flex flex-col text-sm">
              <span className="text-base font-semibold"><bdi>{e.kind === 'errand' ? `${t('Colis :')} ${e.item_description ?? t('livraison libre')}` : (e.shop?.name ?? t('Boutique'))}</bdi></span>
              <span className="text-zinc-500">
                {formatWhen(e.created_at, dateLocale(locale))} · <bdi>{t(e.delivery_address)}</bdi>
              </span>
            </span>
            <span className="flex w-full items-center justify-between gap-3 sm:w-auto">
              <span className="text-lg font-bold tabular-nums">{formatDzd(amount === 'total' ? e.total_dzd : earningOf(e), t)}</span>
              <OrderStatusBadge status={e.status} kind={e.kind} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
