import type { SupabaseClient } from '@supabase/supabase-js'

export type RecurringOrder = {
  id: string
  summary: string
  days: number[]
  at_time: string
  is_active: boolean
  next_run_at: string
  last_error: string | null
  shop: { name: string } | null
}

/** Commandes répétées de la personne connectée (RLS). */
export async function getRecurringOrders(supabase: SupabaseClient): Promise<RecurringOrder[]> {
  const { data } = await supabase
    .from('recurring_orders')
    .select('id, summary, days, at_time, is_active, next_run_at, last_error, shop:shops(name)')
    .order('created_at')
  return (data ?? []) as unknown as RecurringOrder[]
}
