'use client'

import { ShoppingBag } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import { BackLink } from '@/components/layout/BackLink'
import { CartLineRow } from '@/components/cart/CartLineRow'
import { useCart } from '@/hooks/useCart'
import { cartGroups, cartTotal, lineKey, saveCart, setQuantity } from '@/lib/cart'
import { formatDzd } from '@/lib/money'
import { useT } from '@/components/i18n/LocaleProvider'

/** Après « Recommander » : produits qui ne sont plus en vente. */
function MissingNotice() {
  const t = useT()
  const missing = useSearchParams().get('indisponibles')
  if (!missing) return null
  return (
    <p role="status" className="rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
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
        <span className="grid h-24 w-24 place-items-center rounded-full bg-accent-soft text-accent-ink">
          <ShoppingBag aria-hidden className="h-10 w-10" />
        </span>
        <h1 className="text-3xl leading-tight font-bold text-balance">{t('Votre panier est vide')}</h1>
        <Link href="/" className="btn-primary">
          {t('Voir les boutiques')}
        </Link>
      </main>
    )
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <BackLink href="/" label={t('Toutes les boutiques')} />
      <h1 className="text-3xl leading-tight font-bold text-balance">{t('Panier')}</h1>
      <Suspense fallback={null}>
        <MissingNotice />
      </Suspense>

      {cartGroups(cart).map((g) => (
        <section key={g.shopId} className="card flex flex-col px-4 pt-3 pb-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h2 className="text-lg font-bold">{g.shopName}</h2>
            <Link href={`/shops/${g.shopId}`} className="text-action">
              {t('Ajouter des produits')}
            </Link>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {g.lines.map((line) => (
              <CartLineRow key={lineKey(line)} line={line} onQuantity={(q) => saveCart(setQuantity(cart, lineKey(line), q))} />
            ))}
          </ul>
        </section>
      ))}
      {cartGroups(cart).length > 1 && (
        <p className="text-sm text-zinc-500">{t('Une livraison par boutique.')}</p>
      )}

      <section className="card flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between text-lg">
        <span>{t('Sous-total')}</span>
        <span className="text-2xl font-bold tabular-nums">{formatDzd(cartTotal(cart), t)}</span>
      </div>
      <p className="text-sm text-zinc-500">
        {t('La livraison s’ajoute à l’étape suivante. Paiement en espèces.')}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Link
          href="/checkout"
          className="btn-primary min-h-14 text-lg sm:flex-1"
        >
          {t('Commander')}
        </Link>
        <button
          type="button"
          onClick={() => saveCart(null)}
          className="inline-flex min-h-12 items-center justify-center rounded-full px-5 font-semibold text-red-700 transition hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950"
        >
          {t('Vider le panier')}
        </button>
      </div>
      </section>
    </main>
  )
}
