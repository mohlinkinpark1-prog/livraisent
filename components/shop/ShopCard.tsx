import { ArrowUpRight, MapPin } from 'lucide-react'
import Link from 'next/link'
import { translator, type T } from '@/lib/i18n/core'
import type { Shop } from '@/lib/queries/shops'
import { openingLabel, withinHours } from '@/lib/shop/hours'

/** Dégradés de couverture, choisis à partir du nom (stables d'une visite à l'autre). */
const COVERS = [
  'from-orange-400 via-rose-400 to-fuchsia-500',
  'from-amber-300 via-orange-400 to-red-500',
  'from-emerald-400 via-teal-400 to-cyan-500',
  'from-sky-400 via-indigo-400 to-violet-500',
  'from-lime-300 via-emerald-400 to-teal-500',
  'from-rose-300 via-pink-400 to-purple-500',
]

export function coverFor(name: string): string {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return COVERS[h % COVERS.length]
}

export function ShopCard({ shop, t = translator('fr'), now }: { shop: Shop; t?: T; now?: Date }) {
  const at = now ?? new Date()
  const open = shop.is_open && withinHours(shop.opening_hours, at)
  const later = shop.is_open && !open ? openingLabel(shop.opening_hours, at, t) : null
  return (
    <Link
      href={`/shops/${shop.id}`}
      className="card group flex h-full flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]"
    >
      <div className={`relative h-28 bg-gradient-to-br ${coverFor(shop.name)}`}>
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,.45),transparent_55%)]" />
        <span
          aria-hidden
          className="absolute -bottom-6 start-5 grid h-14 w-14 place-items-center rounded-2xl bg-white font-display text-2xl font-bold text-zinc-900 shadow-lg ring-4 ring-white dark:bg-zinc-900 dark:text-white dark:ring-zinc-900"
        >
          {shop.name.trim()[0]?.toUpperCase() ?? '?'}
        </span>
        <span
          className={`absolute top-3 end-3 rounded-full px-2.5 py-1 text-xs font-semibold backdrop-blur ${
            open ? 'bg-white/90 text-emerald-700' : 'bg-black/50 text-white'
          }`}
        >
          {open && <span aria-hidden className="me-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 align-middle" />}
          {open ? t('Ouverte') : later ? `${t('Fermée')} · ${later}` : t('Fermée')}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4 pt-9">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display text-lg font-bold capitalize tracking-tight">{shop.name}</h3>
          <ArrowUpRight aria-hidden className="h-5 w-5 shrink-0 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-link" />
        </div>
        <p className="flex items-center gap-1 text-sm text-zinc-500">
          <MapPin aria-hidden className="h-3.5 w-3.5 shrink-0" />
          <span className="line-clamp-1">{shop.address}</span>
        </p>
        {shop.description && <p className="line-clamp-2 text-sm text-zinc-600 dark:text-zinc-400">{shop.description}</p>}
      </div>
    </Link>
  )
}
