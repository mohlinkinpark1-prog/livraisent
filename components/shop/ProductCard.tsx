import type { ReactNode } from 'react'
import type { Product } from '@/lib/queries/shops'
import { formatDzd } from '@/lib/money'

/** `action` : emplacement du bouton « Ajouter » (branché au panier en tâche 5). */
export function ProductCard({ product, action }: { product: Product; action?: ReactNode }) {
  return (
    <article className="card flex h-full gap-4 p-4 transition hover:shadow-[var(--shadow-lift)]">
      {product.image_url && (
        // eslint-disable-next-line @next/next/no-img-element -- images Supabase Storage, domaine variable
        <img src={product.image_url} alt="" className="h-24 w-24 shrink-0 rounded-2xl object-cover" loading="lazy" />
      )}
      <div className="flex flex-1 flex-col gap-1">
        <h3 className="font-semibold capitalize">{product.name}</h3>
        {product.description && <p className="text-sm text-zinc-500">{product.description}</p>}
        <div className="mt-auto flex items-center justify-between gap-2">
          <span data-testid="price" className="font-display text-lg font-bold">
            {formatDzd(product.price_dzd)}
          </span>
          {action}
        </div>
      </div>
    </article>
  )
}
