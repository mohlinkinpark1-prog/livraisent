import type { Cart } from '@/lib/cart'

export type PastItem = { product_id: string | null; product_name: string; quantity: number }
export type CurrentProduct = { id: string; name: string; price_dzd: number; is_available: boolean }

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
    if (!p || !p.is_available) {
      missing.push(item.product_name)
      continue
    }
    const existing = lines.find((l) => l.productId === p.id)
    if (existing) existing.quantity = Math.min(99, existing.quantity + item.quantity)
    else lines.push({ productId: p.id, shopId: shop.id, name: p.name, priceDzd: p.price_dzd, quantity: Math.min(99, item.quantity) })
  }
  return { cart: lines.length > 0 ? { shopId: shop.id, shopName: shop.name, lines } : null, missing }
}
