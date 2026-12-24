import { lineKey, type Cart } from '@/lib/cart'
import { resolveChoices, type Choices, type OptionGroup } from '@/lib/shop/options'
import { effectivePrice } from '@/lib/shop/promo'

export type PastItem = { product_id: string | null; product_name: string; quantity: number; choices?: Choices }
export type CurrentProduct = { id: string; name: string; price_dzd: number; is_available: boolean; promo_price_dzd?: number | null; promo_ends_at?: string | null; options?: OptionGroup[] }

/**
 * Panier pour recommander : mêmes produits et quantités, aux prix d'aujourd'hui.
 * Les produits supprimés ou indisponibles sont écartés et listés dans `missing`.
 */
export function buildReorderCart(
  shop: { id: string; name: string },
  items: PastItem[],
  products: CurrentProduct[],
): { cart: Cart | null; missing: string[] } {
  const byId = new Map(products.map((p) => [p.id, p]))
  const missing: string[] = []
  const lines: Cart['lines'] = []
  for (const item of items) {
    const p = item.product_id ? byId.get(item.product_id) : undefined
    const choices = item.choices && Object.keys(item.choices).length > 0 ? item.choices : undefined
    const resolved = p && resolveChoices(p.options, choices)
    if (!p || !p.is_available || !resolved) {
      missing.push(item.product_name)
      continue
    }
    const existing = lines.find((l) => lineKey(l) === lineKey({ productId: p.id, choices }))
    if (existing) existing.quantity = Math.min(99, existing.quantity + item.quantity)
    else lines.push({ productId: p.id, shopId: shop.id, name: p.name + resolved.label, priceDzd: effectivePrice(p) + resolved.extraDzd, quantity: Math.min(99, item.quantity), ...(choices && { choices }) })
  }
  return { cart: lines.length > 0 ? { shops: { [shop.id]: shop.name }, lines } : null, missing }
}
