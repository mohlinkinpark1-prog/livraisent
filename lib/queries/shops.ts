import type { SupabaseClient } from '@supabase/supabase-js'
import type { OpeningHours } from '@/lib/shop/hours'
import { createPublicSupabase } from '@/lib/supabase/public'

export type Shop = {
  id: string
  name: string
  description: string | null
  address: string
  is_open: boolean
  opening_hours?: OpeningHours | null
}
export type Product = {
  id: string
  shop_id: string
  name: string
  description: string | null
  price_dzd: number
  image_url: string | null
  promo_price_dzd?: number | null
  promo_ends_at?: string | null
}

const SHOP_COLUMNS = 'id, name, description, address, is_open, opening_hours'
const PRODUCT_COLUMNS = 'id, shop_id, name, description, price_dzd, image_url, promo_price_dzd, promo_ends_at'

/** Boutiques ouvertes et actives, par ordre alphabétique. */
export async function getOpenShops(supabase: SupabaseClient = createPublicSupabase()): Promise<Shop[]> {
  const { data, error } = await supabase
    .from('shops')
    .select(SHOP_COLUMNS)
    .eq('is_active', true)
    .eq('is_open', true)
    .order('name')
  if (error) throw new Error(`Impossible de charger les boutiques : ${error.message}`)
  return (data ?? []) as Shop[]
}

/** Une boutique active (ouverte ou fermée) et ses produits disponibles ; null si introuvable. */
export async function getShopWithProducts(
  shopId: string,
  supabase: SupabaseClient = createPublicSupabase(),
): Promise<{ shop: Shop; products: Product[] } | null> {
  const { data: shop, error } = await supabase
    .from('shops')
    .select(SHOP_COLUMNS)
    .eq('id', shopId)
    .eq('is_active', true)
    .maybeSingle<Shop>()
  if (error || !shop) return null // identifiant invalide ou boutique masquée

  const { data: products, error: productsError } = await supabase
    .from('products')
    .select(PRODUCT_COLUMNS)
    .eq('shop_id', shopId)
    .eq('is_available', true)
    .order('name')
  if (productsError) throw new Error(`Impossible de charger les produits : ${productsError.message}`)

  return { shop, products: (products ?? []) as Product[] }
}

export type PromoProduct = Product & { shop: { name: string } | null }

/** Produits en promotion des boutiques ouvertes, les plus fortes réductions d'abord. */
export async function getPromotions(supabase: SupabaseClient = createPublicSupabase(), now: Date = new Date(), limit = 8): Promise<PromoProduct[]> {
  const { data } = await supabase
    .from('products')
    .select(`${PRODUCT_COLUMNS}, shop:shops!inner(name, is_open, is_active)`)
    .eq('is_available', true)
    .not('promo_price_dzd', 'is', null)
    .or(`promo_ends_at.is.null,promo_ends_at.gt.${now.toISOString()}`)
    .eq('shop.is_open', true)
    .eq('shop.is_active', true)
    .limit(50)
  const rows = (data ?? []) as unknown as PromoProduct[]
  return rows
    .filter((p) => p.promo_price_dzd != null && p.promo_price_dzd < p.price_dzd)
    .sort((a, b) => b.price_dzd - b.promo_price_dzd! - (a.price_dzd - a.promo_price_dzd!) || a.name.localeCompare(b.name))
    .slice(0, limit)
}
