'use client'

import { useState, useTransition } from 'react'
import { deleteProduct, updateProduct } from '@/app/actions/shop'
import type { MyProduct } from '@/lib/queries/boutique'
import { formatDzd } from '@/lib/money'
import { errorBox, secondaryButton } from './boutique-ui'
import { ProductForm } from './ProductForm'

/** Une ligne de la liste « Mes produits » : disponibilité, modification, suppression. */
export function ProductAdminRow({ product }: { product: MyProduct }) {
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function run(action: () => Promise<{ error?: string }>) {
    setError(null)
    startTransition(async () => {
      const result = await action()
      if (result.error) setError(result.error)
    })
  }

  if (editing) {
    return (
      <li className="rounded-xl border border-emerald-600 p-3">
        <ProductForm product={product} onDone={() => setEditing(false)} />
      </li>
    )
  }

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex gap-3">
        {product.image_url && (
          // eslint-disable-next-line @next/next/no-img-element -- images Supabase Storage, domaine variable
          <img src={product.image_url} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" loading="lazy" />
        )}
        <div className="flex flex-1 flex-col">
          <span className="font-medium">{product.name}</span>
          {product.description && <span className="text-sm text-zinc-500">{product.description}</span>}
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">{formatDzd(product.price_dzd)}</span>
        </div>
        <span
          className={`h-fit rounded-full px-2 py-0.5 text-xs ${
            product.is_available
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
              : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
          }`}
        >
          {product.is_available ? 'En vente' : 'Indisponible'}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending}
          className={secondaryButton}
          onClick={() => run(() => updateProduct(product.id, { isAvailable: !product.is_available }))}
        >
          {product.is_available ? 'Rendre indisponible' : 'Remettre en vente'}
        </button>
        <button type="button" disabled={pending} className={secondaryButton} onClick={() => setEditing(true)}>
          Modifier
        </button>
        <button
          type="button"
          disabled={pending}
          className={`${secondaryButton} text-red-700 dark:text-red-400`}
          onClick={() => {
            if (window.confirm(`Supprimer « ${product.name} » ? Cette action est définitive.`)) run(() => deleteProduct(product.id))
          }}
        >
          Supprimer
        </button>
      </div>
      {error && (
        <p role="alert" className={errorBox}>
          {error}
        </p>
      )}
    </li>
  )
}
