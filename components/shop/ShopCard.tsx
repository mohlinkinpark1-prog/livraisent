import { ChevronRight, MapPin } from 'lucide-react'
import Link from 'next/link'
import { CategoryIcon } from '@/components/shop/CategoryIcon'
import { translator, type T } from '@/lib/i18n/core'
import type { Shop } from '@/lib/queries/shops'
import { categoryLabel } from '@/lib/shop/categories'
import { openingLabel, withinHours } from '@/lib/shop/hours'

/** Une boutique dans une liste : icône de son type, nom, adresse, ouverte ou non. */
export function ShopCard({ shop, t = translator('fr'), now }: { shop: Shop; t?: T; now?: Date }) {
  const at = now ?? new Date()
  const open = shop.is_open && withinHours(shop.opening_hours, at)
  const later = shop.is_open && !open ? openingLabel(shop.opening_hours, at, t) : null
  return (
    <Link href={`/shops/${shop.id}`} className="card flex h-full items-center gap-4 p-4 transition hover:shadow-lift">
      <span className="grid h-15 w-15 shrink-0 place-items-center rounded-2xl bg-brand-soft text-link">
        <CategoryIcon category={shop.category} className="h-7 w-7" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h3 className="text-lg leading-tight font-bold first-letter:uppercase"><bdi>{shop.name}</bdi></h3>
        <span className="flex flex-wrap items-center gap-x-2 text-sm">
          <span className={`flex items-center gap-1.5 ${open ? 'font-semibold text-emerald-800 dark:text-emerald-400' : 'font-semibold text-zinc-500'}`}>
            <span aria-hidden className={`h-2 w-2 rounded-full ${open ? 'bg-emerald-600' : 'bg-zinc-400'}`} />
            {open ? t('Ouverte') : later ? `${t('Fermée')} · ${later}` : t('Fermée')}
          </span>
          {shop.category && <span className="text-zinc-500">{t(categoryLabel(shop.category))}</span>}
        </span>
        <span className="flex items-center gap-1 text-sm text-zinc-500">
          <MapPin aria-hidden className="h-3.5 w-3.5 shrink-0" />
          <bdi className="truncate">{t(shop.address)}</bdi>
        </span>
      </div>
      <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-zinc-500 rtl:rotate-180" />
    </Link>
  )
}
