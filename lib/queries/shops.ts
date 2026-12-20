import type { SupabaseClient } from '@supabase/supabase-js'
import { createPublicSupabase } from '@/lib/supabase/public'

export type Shop = { id: string; name: string; description: string | null; address: string; is_open: boolean }
export type Product = {
  id: string
  shop_id: string
  name: string
  description: string | null
  price_dzd: number
  image_url: string | null
}

const SHOP_COLUMNS = 'id, name, description, address, is_open'
const PRODUCT_COLUMNS = 'id, shop_id, name, description, price_dzd, image_url'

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
