'use client'

import { useState, useTransition } from 'react'
import { deleteProduct, updateProduct } from '@/app/actions/shop'
import type { MyProduct } from '@/lib/queries/boutique'
import { formatDzd } from '@/lib/money'
import { errorBox, secondaryButton } from './boutique-ui'
import { ProductForm } from './ProductForm'
import { useT } from '@/components/i18n/LocaleProvider'

/** Une ligne de la liste « Mes produits » : disponibilité, modification, suppression. */
export function ProductAdminRow({ product }: { product: MyProduct }) {
  const t = useT()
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
      <li className="rounded-xl border border-link p-3">
        <ProductForm product={product} onDone={() => setEditing(false)} />
      </li>
    )
  }

  return (
    <li className="flex flex-col gap-2 card p-4">
      <div className="flex gap-3">
        {product.image_url && (
          // eslint-disable-next-line @next/next/no-img-element -- images Supabase Storage, domaine variable
          <img src={product.image_url} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" loading="lazy" />
        )}
        <div className="flex flex-1 flex-col">
          <span className="font-medium">{product.name}</span>
          {product.description && <span className="text-sm text-zinc-500">{product.description}</span>}
          <span className="font-semibold text-link">{formatDzd(product.price_dzd)}</span>
        </div>
        <span
          className={`h-fit rounded-full px-2 py-0.5 text-xs ${
            product.is_available
              ? 'bg-brand-soft text-link'
              : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
          }`}
        >
          {product.is_available ? t('En vente') : t('Indisponible')}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending}
          className={secondaryButton}
          onClick={() => run(() => updateProduct(product.id, { isAvailable: !product.is_available }))}
        >
          {product.is_available ? t('Rendre indisponible') : t('Remettre en vente')}
        </button>
        <button type="button" disabled={pending} className={secondaryButton} onClick={() => setEditing(true)}>
          {t('Modifier')}
        </button>
        <button
          type="button"
          disabled={pending}
          className={`${secondaryButton} text-red-700 dark:text-red-400`}
          onClick={() => {
            if (window.confirm(t('Supprimer « {name} » ? Cette action est définitive.', { name: product.name }))) run(() => deleteProduct(product.id))
          }}
        >
          {t('Supprimer')}
        </button>
      </div>
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
    </li>
  )
}
