import type { SupabaseClient } from '@supabase/supabase-js'

/** Une ligne du classement : prénom, véhicule, note, courses. Jamais de contact. */
export type RankedDriver = {
  rank: number
  id: string
  first_name: string | null
  vehicle_type: string
  rating_avg: number | null
  rating_count: number
  deliveries_count: number
}

/** Livreurs vérifiés classés par note (meilleure moyenne, puis nombre d'avis, puis courses). */
export async function getDriverRanking(supabase: SupabaseClient, limit = 50): Promise<RankedDriver[]> {
  const { data } = await supabase.rpc('get_driver_ranking', { p_limit: limit })
  return ((data ?? []) as RankedDriver[]).map((d) => ({ ...d, rating_avg: d.rating_avg === null ? null : Number(d.rating_avg) }))
}
