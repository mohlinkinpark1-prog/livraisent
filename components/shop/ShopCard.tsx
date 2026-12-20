import Link from 'next/link'
import type { Shop } from '@/lib/queries/shops'

export function ShopCard({ shop }: { shop: Shop }) {
  return (
    <Link
      href={`/shops/${shop.id}`}
      className="flex flex-col gap-1 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm transition hover:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-lg font-semibold">{shop.name}</h2>
        <span
          className={
            shop.is_open
              ? 'shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
              : 'shrink-0 rounded-full bg-zinc-200 px-2 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
          }
        >
          {shop.is_open ? 'Ouverte' : 'Fermée'}
        </span>
      </div>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{shop.address}</p>
      {shop.description && <p className="text-sm text-zinc-500">{shop.description}</p>}
    </Link>
  )
}
