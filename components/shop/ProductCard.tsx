import type { ReactNode } from 'react'
import type { Product } from '@/lib/queries/shops'
import { formatDzd } from '@/lib/money'

/** `action` : emplacement du bouton « Ajouter » (branché au panier en tâche 5). */
export function ProductCard({ product, action }: { product: Product; action?: ReactNode }) {
  return (
    <article className="flex gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
      {product.image_url && (
        // eslint-disable-next-line @next/next/no-img-element -- images Supabase Storage, domaine variable
        <img src={product.image_url} alt="" className="h-20 w-20 shrink-0 rounded-lg object-cover" loading="lazy" />
      )}
      <div className="flex flex-1 flex-col gap-1">
        <h3 className="font-medium">{product.name}</h3>
        {product.description && <p className="text-sm text-zinc-500">{product.description}</p>}
        <div className="mt-auto flex items-center justify-between gap-2">
          <span data-testid="price" className="font-semibold text-emerald-700 dark:text-emerald-400">
            {formatDzd(product.price_dzd)}
          </span>
          {action}
        </div>
      </div>
    </article>
  )
}
