import type { SupabaseClient } from '@supabase/supabase-js'
import type { Shop } from '@/lib/queries/shops'

/** Boutiques favorites de la personne connectée (RLS), fermées comprises, par ordre alphabétique. */
export async function getFavoriteShops(supabase: SupabaseClient): Promise<Shop[]> {
  const { data } = await supabase
    .from('favorite_shops')
    .select('shop:shops!inner(id, name, description, address, is_open, opening_hours, category)')
    .eq('shop.is_active', true)
    .limit(50)
  return ((data ?? []) as unknown as Array<{ shop: Shop }>).map((r) => r.shop).sort((a, b) => a.name.localeCompare(b.name))
}

export async function isFavorite(supabase: SupabaseClient, shopId: string): Promise<boolean> {
  const { data } = await supabase.from('favorite_shops').select('shop_id').eq('shop_id', shopId).maybeSingle()
  return data !== null
}
