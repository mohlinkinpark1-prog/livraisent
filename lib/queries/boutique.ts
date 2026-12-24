import type { SupabaseClient } from '@supabase/supabase-js'
import type { OpeningHours } from '@/lib/shop/hours'
import type { OptionGroup } from '@/lib/shop/options'
import { allRows } from '@/lib/queries/all-rows'

export type MyShop = {
  id: string
  name: string
  description: string | null
  address: string
  lat: number
  lng: number
  phone: string | null
  is_open: boolean
  is_active: boolean
  opening_hours?: OpeningHours | null
  category?: string
  max_distance_km?: number | null
}
export type MyProduct = {
  id: string
  name: string
  description: string | null
  price_dzd: number
  promo_price_dzd?: number | null
  promo_ends_at?: string | null
  image_url: string | null
  is_available: boolean
  options?: OptionGroup[]
}

/** La boutique du compte connecté (null s'il n'en a pas encore). */
export async function getMyShop(supabase: SupabaseClient, userId: string): Promise<MyShop | null> {
  const { data, error } = await supabase
    .from('shops')
    .select('id, name, description, address, lat, lng, phone, is_open, is_active, opening_hours, category, max_distance_km')
    .eq('owner_id', userId)
    .maybeSingle<MyShop>()
  if (error) throw new Error(`Impossible de charger votre boutique : ${error.message}`)
  return data
}

/** Tous les produits de la boutique, disponibles ou non. */
export async function getMyProducts(supabase: SupabaseClient, shopId: string): Promise<MyProduct[]> {
  const { data, error } = await allRows<MyProduct>((from, to) =>
    supabase
      .from('products')
      .select('id, name, description, price_dzd, image_url, is_available, promo_price_dzd, promo_ends_at, options')
      .eq('shop_id', shopId)
      .order('name')
      .order('id')
      .range(from, to),
  )
  if (error) throw new Error(`Impossible de charger vos produits : ${error.message}`)
  return data
}

/** Nombre de produits, sans charger tout le catalogue. */
export async function countMyProducts(supabase: SupabaseClient, shopId: string): Promise<{ total: number; onSale: number }> {
  const count = () => supabase.from('products').select('id', { count: 'exact', head: true }).eq('shop_id', shopId)
  const [total, onSale] = await Promise.all([count(), count().eq('is_available', true)])
  return { total: total.count ?? 0, onSale: onSale.count ?? 0 }
}

/** Commandes que la boutique doit encore traiter : nouvelles ou en préparation. */
export async function countPendingOrders(supabase: SupabaseClient, shopId: string): Promise<number> {
  const { count } = await supabase
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('shop_id', shopId)
    .in('status', ['pending', 'accepted']) // nouvelles + en préparation : tout ce que la boutique doit encore faire
  return count ?? 0
}
