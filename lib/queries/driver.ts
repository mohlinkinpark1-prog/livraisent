import type { SupabaseClient } from '@supabase/supabase-js'
import type { VehicleType } from '@/lib/driver/vehicles'
import { startOfDayAlgiers } from '@/lib/queries/shop-orders'

export type DriverProfile = {
  id: string
  vehicle_type: VehicleType
  is_active: boolean
  is_online: boolean
  last_seen_at: string | null
  current_lat: number | null
  accuracy_m?: number | null
  current_lng: number | null
}

export type DriverDayStats = { delivered: number; earnedDzd: number; inProgress: number }

/** Fiche livreur de la personne connectée (RLS : soi-même), null si pas encore livreur. */
export async function getMyDriver(supabase: SupabaseClient, userId: string): Promise<DriverProfile | null> {
  const { data } = await supabase
    .from('driver_profiles')
    .select('id, vehicle_type, is_active, is_online, last_seen_at, current_lat, current_lng, accuracy_m')
    .eq('id', userId)
    .maybeSingle<DriverProfile>()
  return data ?? null
}

/** Courses du jour (depuis minuit heure d'Alger) : livrées, gains, en cours. */
export async function getDriverDayStats(supabase: SupabaseClient, userId: string, now: Date): Promise<DriverDayStats> {
  const since = startOfDayAlgiers(now)
  const [delivered, inProgress] = await Promise.all([
    supabase
      .from('orders')
      .select('driver_amount_dzd')
      .eq('driver_id', userId)
      .eq('status', 'delivered')
      .gte('delivered_at', since),
    supabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('driver_id', userId)
      .in('status', ['assigned', 'picked_up']),
  ])
  const rows = (delivered.data ?? []) as Array<{ driver_amount_dzd: number }>
  return {
    delivered: rows.length,
    earnedDzd: rows.reduce((sum, r) => sum + r.driver_amount_dzd, 0),
    inProgress: inProgress.count ?? 0,
  }
}
