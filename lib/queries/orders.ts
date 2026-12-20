import type { SupabaseClient } from '@supabase/supabase-js'
import type { OrderStatus } from '@/lib/types'

export type OrderDetail = {
  id: string
  customer_id: string
  shop_id: string
  status: OrderStatus
  subtotal_dzd: number
  delivery_fee_dzd: number
  total_dzd: number
  delivery_address: string
  notes: string | null
  cancel_reason: string | null
  created_at: string
}
export type OrderItem = {
  id: string
  product_name: string
  unit_price_dzd: number
  quantity: number
  line_total_dzd: number
}

const ORDER_COLUMNS =
  'id, customer_id, shop_id, status, subtotal_dzd, delivery_fee_dzd, total_dzd, delivery_address, notes, cancel_reason, created_at'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const FINAL: OrderStatus[] = ['delivered', 'failed', 'cancelled']

/**
 * Détail d'une commande pour la personne connectée (RLS : seules les parties
 * prenantes la voient). Le code de livraison n'est renvoyé qu'au client de la
 * commande, et seulement tant qu'elle n'est pas terminée. null si introuvable.
 */
export async function getOrderDetail(
  supabase: SupabaseClient,
  orderId: string,
  viewerId: string,
): Promise<{ order: OrderDetail; items: OrderItem[]; shopName: string | null; deliveryCode: string | null } | null> {
  if (!UUID.test(orderId)) return null

  const { data: order, error } = await supabase
    .from('orders')
    .select(ORDER_COLUMNS)
    .eq('id', orderId)
    .maybeSingle<OrderDetail>()
  if (error || !order) return null

  const isCustomer = order.customer_id === viewerId
  const showCode = isCustomer && !FINAL.includes(order.status)

  const [itemsRes, shopRes, codeRes] = await Promise.all([
    supabase.from('order_items').select('id, product_name, unit_price_dzd, quantity, line_total_dzd').eq('order_id', orderId),
    supabase.from('shops').select('name').eq('id', order.shop_id).maybeSingle<{ name: string }>(),
    showCode
      ? supabase.from('delivery_codes').select('code').eq('order_id', orderId).maybeSingle<{ code: string }>()
      : Promise.resolve({ data: null }),
  ])

  return {
    order,
    items: (itemsRes.data ?? []) as OrderItem[],
    shopName: shopRes.data?.name ?? null,
    deliveryCode: codeRes.data?.code ?? null,
  }
}
