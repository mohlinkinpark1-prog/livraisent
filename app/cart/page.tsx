'use client'

import Link from 'next/link'
import { CartLineRow } from '@/components/cart/CartLineRow'
import { useCart } from '@/hooks/useCart'
import { cartTotal, saveCart, setQuantity } from '@/lib/cart'
import { formatDzd } from '@/lib/money'

export default function CartPage() {
  const cart = useCart()

  if (!cart || cart.lines.length === 0) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
        <h1 className="text-2xl font-semibold">Votre panier est vide</h1>
        <Link href="/" className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700">
          Voir les boutiques
        </Link>
      </main>
    )
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 sm:p-8">
      <Link href={`/shops/${cart.shopId}`} className="text-sm text-emerald-700 underline dark:text-emerald-400">
        ← Retour à {cart.shopName}
      </Link>
      <h1 className="text-2xl font-semibold">Panier · {cart.shopName}</h1>

      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {cart.lines.map((line) => (
          <CartLineRow key={line.productId} line={line} onQuantity={(q) => saveCart(setQuantity(cart, line.productId, q))} />
        ))}
      </ul>

      <div className="flex items-center justify-between border-t border-zinc-200 pt-4 text-lg dark:border-zinc-800">
        <span>Sous-total</span>
        <span className="font-semibold tabular-nums">{formatDzd(cartTotal(cart))}</span>
      </div>
      <p className="text-sm text-zinc-500">
        Frais de livraison ajoutés à l’étape suivante. Paiement en espèces au livreur.
      </p>

      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Link
          href="/checkout"
          className="rounded-lg bg-emerald-600 px-4 py-3 text-center font-medium text-white hover:bg-emerald-700 sm:flex-1"
        >
          Commander
        </Link>
        <button
          type="button"
          onClick={() => saveCart(null)}
          className="rounded-lg border border-zinc-300 px-4 py-3 font-medium hover:border-red-500 hover:text-red-600 dark:border-zinc-700"
        >
          Vider le panier
        </button>
      </div>
    </main>
  )
}
