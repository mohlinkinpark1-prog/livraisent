'use server'

import { z } from 'zod'
import type { Cart } from '@/lib/cart'
import { buildReorderCart, type CurrentProduct, type PastItem } from '@/lib/orders/reorder'
import { createServerSupabase } from '@/lib/supabase/server'

/** Prépare le panier d'une ancienne commande (RLS : le client voit ses commandes). */
export async function reorder(orderId: string): Promise<{ cart: Cart; missing: string[] } | { error: string }> {
  if (!z.uuid().safeParse(orderId).success) return { error: 'Commande introuvable' }
  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims?.sub as string | undefined
  if (!userId) return { error: 'Connectez-vous' }

  const { data: order } = await supabase
    .from('orders')
    .select('id, shop_id, customer_id, shop:shops(id, name, is_active)')
    .eq('id', orderId)
    .eq('customer_id', userId)
    .maybeSingle<{ shop_id: string | null; shop: { id: string; name: string; is_active: boolean } | null }>()
  if (!order?.shop || !order.shop.is_active) return { error: 'Cette boutique n’est plus disponible' }

  const { data: items } = await supabase.from('order_items').select('product_id, product_name, quantity, choices').eq('order_id', orderId)
  const ids = ((items ?? []) as PastItem[]).map((i) => i.product_id).filter((id): id is string => !!id)
  const { data: products } = ids.length
    ? await supabase.from('products').select('id, name, price_dzd, is_available, promo_price_dzd, promo_ends_at, options').in('id', ids)
    : { data: [] }

  const { cart, missing } = buildReorderCart(order.shop, (items ?? []) as PastItem[], (products ?? []) as CurrentProduct[])
  if (!cart) return { error: 'Aucun de ces produits n’est disponible aujourd’hui' }
  return { cart, missing }
}
