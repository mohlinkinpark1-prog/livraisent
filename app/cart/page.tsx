'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import { CartLineRow } from '@/components/cart/CartLineRow'
import { useCart } from '@/hooks/useCart'
import { cartTotal, saveCart, setQuantity } from '@/lib/cart'
import { formatDzd } from '@/lib/money'
import { useT } from '@/components/i18n/LocaleProvider'

/** Après « Recommander » : produits qui ne sont plus en vente. */
function MissingNotice() {
  const t = useT()
  const missing = useSearchParams().get('indisponibles')
  if (!missing) return null
  return (
    <p role="status" className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
      {t('Plus disponibles aujourd’hui : {items}', { items: missing })}
    </p>
  )
}

export default function CartPage() {
  const t = useT()
  const cart = useCart()

  if (!cart || cart.lines.length === 0) {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-4 p-4 text-center">
        <h1 className="text-3xl font-bold">{t('Votre panier est vide')}</h1>
        <Link href="/" className="btn-primary">
          {t('Voir les boutiques')}
        </Link>
      </main>
    )
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <Link href={`/shops/${cart.shopId}`} className="text-sm text-link underline">
        {t('← Retour à {shop}', { shop: cart.shopName })}
      </Link>
      <h1 className="text-3xl font-bold">{t('Panier')} · {cart.shopName}</h1>
      <Suspense fallback={null}>
        <MissingNotice />
      </Suspense>

      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {cart.lines.map((line) => (
          <CartLineRow key={line.productId} line={line} onQuantity={(q) => saveCart(setQuantity(cart, line.productId, q))} />
        ))}
      </ul>

      <div className="flex items-center justify-between border-t border-zinc-200 pt-4 text-lg dark:border-zinc-800">
        <span>{t('Sous-total')}</span>
        <span className="font-semibold tabular-nums">{formatDzd(cartTotal(cart))}</span>
      </div>
      <p className="text-sm text-zinc-500">
        {t('Frais de livraison ajoutés à l’étape suivante. Paiement en espèces au livreur.')}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Link
          href="/checkout"
          className="btn-primary sm:flex-1"
        >
          {t('Commander')}
        </Link>
        <button
          type="button"
          onClick={() => saveCart(null)}
          className="inline-flex min-h-12 items-center justify-center rounded-full px-5 font-semibold text-zinc-600 ring-1 ring-black/10 transition hover:text-red-600 hover:ring-red-300 dark:text-zinc-300 dark:ring-white/15"
        >
          {t('Vider le panier')}
        </button>
      </div>
    </main>
  )
}
