'use server'

import { z } from 'zod'
import { notifyLater } from '@/lib/notifications/later'
import { createServerSupabase } from '@/lib/supabase/server'

export type CreateOrderInput = {
  shopId: string
  items: Array<{ productId: string; quantity: number }>
  address: string
  lat: number
  lng: number
  notes?: string
  /** Prix de livraison proposé par le client (DA) ; absent = prix suggéré. */
  deliveryFeeDzd?: number
}

const schema = z.object({
  shopId: z.uuid({ error: 'Boutique invalide' }),
  items: z
    .array(
      z.object({
        productId: z.uuid({ error: 'Produit invalide' }),
        quantity: z.int({ error: 'Quantité invalide' }).min(1, { error: 'Quantité invalide' }).max(99, { error: 'Quantité invalide' }),
      }),
    )
    .min(1, { error: 'Panier vide' })
    .max(50, { error: 'Trop d’articles dans une seule commande' }),
  address: z.string().trim().min(1, { error: 'Choisissez une adresse de livraison' }).max(300),
  lat: z.number({ error: 'Position de livraison invalide' }).min(-90, { error: 'Position de livraison invalide' }).max(90, { error: 'Position de livraison invalide' }),
  lng: z.number({ error: 'Position de livraison invalide' }).min(-180, { error: 'Position de livraison invalide' }).max(180, { error: 'Position de livraison invalide' }),
  notes: z.string().trim().max(500, { error: 'Indications trop longues (500 caractères maximum)' }).optional(),
  deliveryFeeDzd: z.int({ error: 'Prix de livraison invalide' }).min(1, { error: 'Prix de livraison invalide' }).optional(),
})

/** Erreurs métier levées par create_order (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'

/** Crée la commande via la fonction Postgres create_order (prix relus en base). */
export async function createOrder(input: CreateOrderInput): Promise<{ orderId: string } | { error: string }> {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Commande invalide' }
  const { shopId, items, address, lat, lng, notes, deliveryFeeDzd } = parsed.data

  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return { error: 'Connectez-vous pour commander' }

  const { data, error } = await supabase.rpc('create_order', {
    p_shop_id: shopId,
    p_items: items.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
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
  notifyLater('created', orderId)
  return { orderId }
}
