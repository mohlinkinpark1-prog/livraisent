import type { SupabaseClient } from '@supabase/supabase-js'
import { groupDues, type Due, type DueOrder } from '@/lib/driver/cash'
import { startOfDayAlgiers } from '@/lib/queries/shop-orders'

/** Argent des boutiques encore chez les livreurs : ceux d'un livreur, d'une boutique, ou tous (admin). */
export async function getDues(supabase: SupabaseClient, by: { driverId?: string; shopId?: string } = {}): Promise<Due[]> {
  let query = supabase
    .from('orders')
    .select('id, shop_amount_dzd, delivered_at, driver_id, shop_id, shop:shops(name, phone)')
    .eq('status', 'delivered')
    .eq('kind', 'shop')
    .is('shop_paid_at', null)
  if (by.driverId) query = query.eq('driver_id', by.driverId)
  if (by.shopId) query = query.eq('shop_id', by.shopId)
  const { data, error } = await query.order('delivered_at').limit(1000)
  if (error) throw new Error(`Impossible de charger la caisse : ${error.message}`)
  return groupDues((data ?? []) as unknown as DueOrder[])
}

/** Espèces reçues des clients depuis minuit (heure d'Alger). */
export async function getCashToday(supabase: SupabaseClient, driverId: string, now: Date): Promise<number> {
  const { data, error } = await supabase
    .from('orders')
    .select('total_dzd, cash_received_dzd')
    .eq('driver_id', driverId)
    .eq('status', 'delivered')
    .gte('delivered_at', startOfDayAlgiers(now))
  if (error) throw new Error(`Impossible de charger la caisse : ${error.message}`)
  return ((data ?? []) as Array<{ total_dzd: number; cash_received_dzd: number | null }>).reduce(
    (sum, o) => sum + (o.cash_received_dzd ?? o.total_dzd),
    0,
  )
}
