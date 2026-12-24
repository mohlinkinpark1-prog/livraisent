import type { ReactNode } from 'react'
import type { Product } from '@/lib/queries/shops'
import { translator, type T } from '@/lib/i18n/core'
import { formatDzd } from '@/lib/money'
import { discountPct, promoActive } from '@/lib/shop/promo'

/** `action` : emplacement du bouton « Ajouter » (branché au panier en tâche 5). */
export function ProductCard({ product, action, now, t = translator('fr') }: { product: Product; action?: ReactNode; now?: Date; t?: T }) {
  const promo = promoActive(product, now)
  return (
    <article className="card flex h-full gap-4 p-4 transition hover:shadow-lift">
      {product.image_url && (
        // eslint-disable-next-line @next/next/no-img-element -- images Supabase Storage, domaine variable
        <img src={product.image_url} alt="" className="h-24 w-24 shrink-0 rounded-2xl object-cover" loading="lazy" />
      )}
      <div className="flex flex-1 flex-col gap-1">
        <h3 className="text-[1.0625rem] leading-snug font-semibold first-letter:uppercase"><bdi>{product.name}</bdi></h3>
        {product.description && <p className="text-sm text-zinc-500">{product.description}</p>}
        <div className="mt-auto flex items-center pt-1 justify-between gap-2">
          {promo ? (
            <span data-testid="price" className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-display text-xl font-bold text-accent-ink">{formatDzd(product.promo_price_dzd!, t)}</span>
              <s className="text-sm text-zinc-500">{formatDzd(product.price_dzd, t)}</s>
              <span className="self-center rounded-full bg-accent-soft px-2 py-0.5 text-xs font-bold text-accent-ink">-{discountPct(product)} %</span>
            </span>
          ) : (
            <span data-testid="price" className="font-display text-xl font-bold">
              {formatDzd(product.price_dzd, t)}
            </span>
          )}
          {action}
        </div>
      </div>
    </article>
  )
}
