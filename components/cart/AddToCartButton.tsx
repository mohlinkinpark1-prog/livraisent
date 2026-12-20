'use client'

import { useState } from 'react'
import { addToCart, loadCart, saveCart } from '@/lib/cart'
import type { Product } from '@/lib/queries/shops'

export function AddToCartButton({
  product,
  shopName,
  disabled = false,
}: {
  product: Product
  shopName: string
  disabled?: boolean
}) {
  const [message, setMessage] = useState<string | null>(null)

  function add() {
    const { cart, replaced } = addToCart(
      loadCart(),
      { productId: product.id, shopId: product.shop_id, name: product.name, priceDzd: product.price_dzd, quantity: 1 },
      shopName,
    )
    saveCart(cart)
    setMessage(replaced ? 'Panier vidé : un seul magasin par commande' : 'Ajouté au panier')
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={add}
        disabled={disabled}
        aria-label={`Ajouter ${product.name} au panier`}
        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-zinc-300 dark:disabled:bg-zinc-700"
      >
        Ajouter
      </button>
      {message && (
        <p role="status" className="text-xs text-zinc-600 dark:text-zinc-400">
          {message}
        </p>
      )}
    </div>
  )
}
