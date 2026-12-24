import type { SupabaseClient } from '@supabase/supabase-js'

export type AdminPromo = {
  id: string
  code: string
  discount_dzd: number
  max_uses: number
  first_order_only: boolean
  expires_at: string | null
  is_active: boolean
  uses: number
  /** Réductions des commandes livrées, rendues aux livreurs en points. */
  given_dzd: number
}

export async function getPromos(supabase: SupabaseClient): Promise<AdminPromo[]> {
  const { data, error } = await supabase.rpc('admin_list_promos')
  if (error) throw new Error(`Impossible de charger les codes promo : ${error.message}`)
  return (data ?? []) as AdminPromo[]
}
