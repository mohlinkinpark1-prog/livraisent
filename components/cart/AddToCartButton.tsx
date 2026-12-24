'use client'

import { Plus } from 'lucide-react'
import { useState } from 'react'
import { ChoiceDialog } from '@/components/cart/ChoiceDialog'
import { addToCart, loadCart, saveCart } from '@/lib/cart'
import type { Product } from '@/lib/queries/shops'
import { resolveChoices, type Choices } from '@/lib/shop/options'
import { effectivePrice } from '@/lib/shop/promo'
import { useT } from '@/components/i18n/LocaleProvider'

export function AddToCartButton({
  product,
  shopName,
  disabled = false,
}: {
  product: Product
  shopName: string
  disabled?: boolean
}) {
  const t = useT()
  const [message, setMessage] = useState<string | null>(null)

  const [choosing, setChoosing] = useState(false)
  const options = product.options ?? []

  function add(choices?: Choices) {
    const resolved = resolveChoices(options, choices)
    if (!resolved) return
    setChoosing(false)
    const { cart, tooManyShops } = addToCart(
      loadCart(),
      { productId: product.id, shopId: product.shop_id, name: product.name + resolved.label, priceDzd: effectivePrice(product) + resolved.extraDzd, quantity: 1, choices },
      shopName,
    )
    if (tooManyShops) {
      setMessage(t('Trois boutiques maximum par panier : commandez d’abord celles-ci'))
      return
    }
    saveCart(cart)
    setMessage(t('Ajouté au panier'))
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => (options.length > 0 ? setChoosing(true) : add())}
        disabled={disabled}
        aria-label={t('Ajouter {name} au panier', { name: product.name })}
        className="btn-primary min-h-10 px-4 text-sm disabled:cursor-not-allowed"
      >
        <Plus aria-hidden className="h-4 w-4" />
        {t('Ajouter')}
      </button>
      {choosing && (
        <ChoiceDialog name={product.name} priceDzd={effectivePrice(product)} options={options} onAdd={add} onClose={() => setChoosing(false)} />
      )}
      {message && (
        <p role="status" className="text-xs text-zinc-600 dark:text-zinc-400">
          {t(message)}
        </p>
      )}
    </div>
  )
}
