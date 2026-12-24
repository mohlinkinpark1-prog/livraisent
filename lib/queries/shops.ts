import type { SupabaseClient } from '@supabase/supabase-js'
import type { OpeningHours } from '@/lib/shop/hours'
import type { OptionGroup } from '@/lib/shop/options'
import type { ShopCategory } from '@/lib/shop/categories'
import { createPublicSupabase } from '@/lib/supabase/public'

export type Shop = {
  id: string
  name: string
  description: string | null
  address: string
  is_open: boolean
  opening_hours?: OpeningHours | null
  category?: ShopCategory
  max_distance_km?: number | null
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
  options?: OptionGroup[]
}

const SHOP_COLUMNS = 'id, name, description, address, is_open, opening_hours, category, max_distance_km'
const PRODUCT_COLUMNS = 'id, shop_id, name, description, price_dzd, image_url, promo_price_dzd, promo_ends_at, options'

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

/** Produits affichés d'un coup sur la page d'une boutique, puis à chaque « Voir plus ». */
export const SHOP_PAGE_SIZE = 60
const SHOP_PAGE_MAX = 960 // la base renvoie 1000 lignes au plus

/**
 * Une boutique active (ouverte ou fermée) et ses premiers produits disponibles,
 * filtrés par la recherche ; null si introuvable.
 */
export async function getShopWithProducts(
  shopId: string,
  supabase: SupabaseClient = createPublicSupabase(),
  { limit = SHOP_PAGE_SIZE, query = '' }: { limit?: number; query?: string } = {},
): Promise<{ shop: Shop; products: Product[]; hasMore: boolean } | null> {
  const { data: shop, error } = await supabase
    .from('shops')
    .select(SHOP_COLUMNS)
    .eq('id', shopId)
    .eq('is_active', true)
    .maybeSingle<Shop>()
  if (error || !shop) return null // identifiant invalide ou boutique masquée

  const shown = Math.min(Math.max(limit, SHOP_PAGE_SIZE), SHOP_PAGE_MAX)
  let request = supabase.from('products').select(PRODUCT_COLUMNS).eq('shop_id', shopId).eq('is_available', true)
  for (const w of searchWords(query)) request = request.ilike('search_name', `%${w}%`)
  // Un produit de plus que demandé : il dit s'il en reste
  const { data, error: productsError } = await request.order('name').order('id').range(0, shown)
  if (productsError) throw new Error(`Impossible de charger les produits : ${productsError.message}`)

  const products = (data ?? []) as Product[]
  return { shop, products: products.slice(0, shown), hasMore: products.length > shown }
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

export type SearchHit = Product & { shop: { id: string; name: string; is_open: boolean; opening_hours?: OpeningHours | null } }

/**
 * Mots d'une recherche, prêts pour ilike (jokers échappés), 5 au plus. Sans
 * accents latins ni majuscules, comme la colonne search_name de la base.
 */
export function searchWords(query: string): string[] {
  return query
    .normalize('NFD')
    .replace(/(\p{Script=Latin})[\u0300-\u036f]+/gu, '$1')
    .normalize('NFC')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .split(/\s+/)
    .map((w) => w.trim().replace(/[\\%_]/g, (c) => `\\${c}`))
    .filter((w) => w.length >= 2)
    .slice(0, 5)
}

/**
 * Produits disponibles des boutiques ouvertes dont le nom contient tous les mots
 * cherchés, sans tenir compte des accents (« cafe » trouve « Café »).
 */
export async function searchProducts(query: string, supabase: SupabaseClient = createPublicSupabase(), limit = 40): Promise<SearchHit[]> {
  const words = searchWords(query)
  if (words.length === 0) return []
  let request = supabase
    .from('products')
    .select(`${PRODUCT_COLUMNS}, shop:shops!inner(id, name, is_open, is_active, opening_hours)`)
    .eq('is_available', true)
    .eq('shop.is_open', true)
    .eq('shop.is_active', true)
  for (const w of words) request = request.ilike('search_name', `%${w}%`)
  const { data, error } = await request.order('price_dzd').limit(limit)
  if (error) throw new Error(`Recherche impossible : ${error.message}`)
  return (data ?? []) as unknown as SearchHit[]
}

/** Boutiques ouvertes dont le nom contient tous les mots cherchés. */
export async function searchShops(query: string, supabase: SupabaseClient = createPublicSupabase()): Promise<Shop[]> {
  const words = searchWords(query)
  if (words.length === 0) return []
  let request = supabase.from('shops').select(SHOP_COLUMNS).eq('is_active', true).eq('is_open', true)
  for (const w of words) request = request.ilike('search_name', `%${w}%`)
  const { data } = await request.order('name').limit(10)
  return (data ?? []) as Shop[]
}
