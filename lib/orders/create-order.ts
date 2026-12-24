'use server'

import { z } from 'zod'
import type { Choices } from '@/lib/shop/options'
import { notifyLater } from '@/lib/notifications/later'
import { attachPlace, placeSchema } from '@/lib/orders/attach-place'
import type { Place } from '@/lib/orders/place'
import { createServerSupabase } from '@/lib/supabase/server'

export type CreateOrderInput = {
  shopId: string
  items: Array<{ productId: string; quantity: number; choices?: Choices }>
  address: string
  lat: number
  lng: number
  notes?: string
  /** Repère et photo de la porte, vus par le seul livreur de la course. */
  place?: Place
  /** Prix de livraison proposé par le client (DA) ; absent = prix suggéré. */
  deliveryFeeDzd?: number
  /** Code promo déjà vérifié à l'écran ; la base le revérifie. */
  promoCode?: string
}

const schema = z.object({
  shopId: z.uuid({ error: 'Boutique invalide' }),
  items: z
    .array(
      z.object({
        productId: z.uuid({ error: 'Produit invalide' }),
        quantity: z.int({ error: 'Quantité invalide' }).min(1, { error: 'Quantité invalide' }).max(99, { error: 'Quantité invalide' }),
        choices: z.record(z.string().max(40), z.array(z.string().max(40)).max(20)).optional(),
      }),
    )
    .min(1, { error: 'Panier vide' })
    .max(50, { error: 'Trop d’articles dans une seule commande' }),
  address: z.string().trim().min(1, { error: 'Choisissez une adresse de livraison' }).max(300),
  lat: z.number({ error: 'Position de livraison invalide' }).min(-90, { error: 'Position de livraison invalide' }).max(90, { error: 'Position de livraison invalide' }),
  lng: z.number({ error: 'Position de livraison invalide' }).min(-180, { error: 'Position de livraison invalide' }).max(180, { error: 'Position de livraison invalide' }),
  notes: z.string().trim().max(500, { error: 'Indications trop longues (500 caractères maximum)' }).optional(),
  place: placeSchema.optional(),
  deliveryFeeDzd: z.int({ error: 'Prix de livraison invalide' }).min(1, { error: 'Prix de livraison invalide' }).optional(),
  promoCode: z.string().max(40, { error: 'Code promo inconnu' }).optional(),
})

/** Erreurs métier levées par create_order (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'

/** Crée la commande via la fonction Postgres create_order (prix relus en base). */
export async function createOrder(input: CreateOrderInput): Promise<{ orderId: string } | { error: string }> {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Commande invalide' }
  const { shopId, items, address, lat, lng, notes, deliveryFeeDzd, promoCode } = parsed.data

  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return { error: 'Connectez-vous pour commander' }

  const { data, error } = await supabase.rpc(promoCode ? 'create_order_with_promo' : 'create_order', {
    ...(promoCode && { p_promo_code: promoCode }),
    p_shop_id: shopId,
    p_items: items.map((i) => ({ product_id: i.productId, quantity: i.quantity, ...(i.choices && { choices: i.choices }) })),
    p_address: address,
    p_lat: lat,
    p_lng: lng,
    p_notes: notes || null,
    p_delivery_fee_dzd: deliveryFeeDzd ?? null,
  })
  if (error) {
    return { error: error.code === BUSINESS_ERROR ? error.message : 'La commande n’a pas pu être créée, réessayez' }
  }
  const orderId = (data as { id: string }).id
  await attachPlace(supabase, orderId, parsed.data.place)
  notifyLater('created', orderId)
  return { orderId }
}

export type MultiOrderResult = {
  /** Commandes créées, dans l'ordre des boutiques */
  created: Array<{ shopId: string; orderId: string }>
  /** Boutiques dont la commande a été refusée (fermée, produit indisponible…) */
  failed: Array<{ shopId: string; error: string }>
}

/**
 * Panier multi-boutiques : une commande par boutique, même adresse et même
 * prix proposé par défaut. Une commande refusée n'empêche pas les autres.
 * Le code promo sert une fois : pour la première commande acceptée.
 */
export async function createOrders(
  groups: Array<{ shopId: string; items: CreateOrderInput['items']; deliveryFeeDzd?: number }>,
  common: Omit<CreateOrderInput, 'shopId' | 'items'>,
): Promise<MultiOrderResult | { error: string }> {
  if (!Array.isArray(groups) || groups.length === 0) return { error: 'Panier vide' }
  if (groups.length > 3) return { error: 'Trois boutiques maximum par commande groupée' }
  if (new Set(groups.map((g) => g.shopId)).size !== groups.length) return { error: 'Commande invalide' }
  const result: MultiOrderResult = { created: [], failed: [] }
  for (const g of groups) {
    const r = await createOrder({ ...common, shopId: g.shopId, items: g.items, deliveryFeeDzd: g.deliveryFeeDzd ?? common.deliveryFeeDzd, promoCode: result.created.length === 0 ? common.promoCode : undefined })
    if ('error' in r) result.failed.push({ shopId: g.shopId, error: r.error })
    else result.created.push({ shopId: g.shopId, orderId: r.orderId })
  }
  return result
}
