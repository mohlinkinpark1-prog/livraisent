import type { SupabaseClient } from '@supabase/supabase-js'
import type { OrderStatus } from '@/lib/types'

export type OrderDetail = {
  id: string
  customer_id: string
  shop_id: string | null
  kind: 'shop' | 'errand'
  pickup_address: string | null
  pickup_lat: number | null
  pickup_lng: number | null
  pickup_phone: string | null
  recipient_phone: string | null
  item_description: string | null
  purchase_budget_dzd?: number | null
  purchase_amount_dzd?: number | null
  receipt_path?: string | null
  driver_id: string | null
  status: OrderStatus
  subtotal_dzd: number
  delivery_fee_dzd: number
  delivery_discount_dzd?: number
  total_dzd: number
  delivery_address: string
  delivery_lat: number
  delivery_lng: number
  notes: string | null
  cancel_reason: string | null
  created_at: string
  ready_at?: string | null
  scheduled_for?: string | null
  /** Client pas encore confirmé par WhatsApp (0029, 0030). */
  needs_confirmation?: boolean
  /** La boutique attend la réponse du client sur un produit manquant (0042). */
  missing_asked_at?: string | null
  /** Photo prise à la remise (0056). */
  delivery_photo_path?: string | null
  /** Le livreur fait une autre livraison sur le même trajet (0058). */
  shared_course?: boolean
}
export type OrderItem = {
  id: string
  product_name: string
  unit_price_dzd: number
  quantity: number
  line_total_dzd: number
  missing?: boolean
}

const ORDER_COLUMNS =
  'id, customer_id, shop_id, kind, pickup_address, pickup_lat, pickup_lng, pickup_phone, recipient_phone, item_description, purchase_budget_dzd, purchase_amount_dzd, receipt_path, driver_id, status, subtotal_dzd, delivery_fee_dzd, delivery_discount_dzd, total_dzd, delivery_address, delivery_lat, delivery_lng, notes, cancel_reason, created_at, ready_at, scheduled_for, needs_confirmation, missing_asked_at, delivery_photo_path, shared_course'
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
): Promise<{
  order: OrderDetail
  items: OrderItem[]
  shopName: string | null
  shop: { name: string; lat: number; lng: number } | null
  deliveryCode: string | null
  tracking: { lat: number; lng: number; updatedAt: string; accuracyM: number | null } | null
} | null> {
  if (!UUID.test(orderId)) return null

  const { data: order, error } = await supabase
    .from('orders')
    .select(ORDER_COLUMNS)
    .eq('id', orderId)
    .maybeSingle<OrderDetail>()
  if (error || !order) return null

  const isCustomer = order.customer_id === viewerId
  const showCode = isCustomer && !FINAL.includes(order.status)

  const [itemsRes, shopRes, codeRes, trackRes] = await Promise.all([
    supabase.from('order_items').select('id, product_name, unit_price_dzd, quantity, line_total_dzd, missing').eq('order_id', orderId),
    order.shop_id
      ? supabase.from('shops').select('name, lat, lng').eq('id', order.shop_id).maybeSingle<{ name: string; lat: number; lng: number }>()
      : Promise.resolve({ data: null }),
    showCode
      ? supabase.from('delivery_codes').select('code').eq('order_id', orderId).maybeSingle<{ code: string }>()
      : Promise.resolve({ data: null }),
    order.driver_id
      ? supabase
          .from('order_tracking')
          .select('lat, lng, updated_at, accuracy_m')
          .eq('order_id', orderId)
          .maybeSingle<{ lat: number; lng: number; updated_at: string; accuracy_m: number | null }>()
      : Promise.resolve({ data: null }),
  ])

  return {
    order,
    items: (itemsRes.data ?? []) as OrderItem[],
    shopName: shopRes.data?.name ?? null,
    // Livraison libre : le point de départ tient la place de la boutique sur la carte
    shop:
      shopRes.data ??
      (order.kind === 'errand' && order.pickup_lat !== null && order.pickup_lng !== null
        ? { name: 'Départ', lat: order.pickup_lat, lng: order.pickup_lng }
        : null),
    deliveryCode: codeRes.data?.code ?? null,
    tracking: trackRes.data ? {
          lat: trackRes.data.lat,
          lng: trackRes.data.lng,
          updatedAt: trackRes.data.updated_at,
          accuracyM: trackRes.data.accuracy_m ?? null,
        } : null,
  }
}

/** Numéro du livreur, pour le client et pendant la course seulement (0044) ; null sinon. */
export async function getDriverPhone(supabase: SupabaseClient, orderId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('get_course_driver_phone', { p_order_id: orderId })
  return error ? null : ((data as string | null) ?? null)
}
