import type { SupabaseClient } from '@supabase/supabase-js'

export type CounterOffer = {
  id: string
  order_id: string
  driver_id: string
  fee_dzd: number
  status: 'pending' | 'accepted' | 'declined'
  created_at: string
}

const COLUMNS = 'id, order_id, driver_id, fee_dzd, status, created_at'

/** Contre-offres en attente pour une commande (RLS : le client de la commande). Moins chère d'abord. */
export async function getPendingCounterOffers(supabase: SupabaseClient, orderId: string): Promise<CounterOffer[]> {
  const { data } = await supabase
    .from('fee_counter_offers')
    .select(COLUMNS)
    .eq('order_id', orderId)
    .eq('status', 'pending')
    .order('fee_dzd')
  return (data ?? []) as CounterOffer[]
}

/** Contre-offres du livreur, par commande (RLS : les siennes). */
export async function getMyCounterOffers(supabase: SupabaseClient, driverId: string): Promise<Map<string, CounterOffer>> {
  const { data } = await supabase.from('fee_counter_offers').select(COLUMNS).eq('driver_id', driverId)
  return new Map(((data ?? []) as CounterOffer[]).map((o) => [o.order_id, o]))
}
