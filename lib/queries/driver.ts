import type { SupabaseClient } from '@supabase/supabase-js'
import { DOCUMENT_TYPES, DRIVER_DOCS_BUCKET, type DocumentType, type VerificationStatus } from '@/lib/driver/documents'
import type { VehicleType } from '@/lib/driver/vehicles'
import { earningOf, earningsSince, summarizeEarnings, type EarningRow, type EarningsSummary } from '@/lib/driver/earnings'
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
  verification_status: VerificationStatus
  verification_note: string | null
  plate_number: string | null
}

export type DriverDayStats = { delivered: number; earnedDzd: number; inProgress: number }

/** Fiche livreur de la personne connectée (RLS : soi-même), null si pas encore livreur. */
export async function getMyDriver(supabase: SupabaseClient, userId: string): Promise<DriverProfile | null> {
  const { data } = await supabase
    .from('driver_profiles')
    .select('id, vehicle_type, is_active, is_online, last_seen_at, current_lat, current_lng, accuracy_m, verification_status, verification_note, plate_number')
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
      .select('driver_amount_dzd, purchase_amount_dzd')
      .eq('driver_id', userId)
      .eq('status', 'delivered')
      .gte('delivered_at', since),
    supabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('driver_id', userId)
      .in('status', ['assigned', 'picked_up']),
  ])
  const rows = (delivered.data ?? []) as Array<Pick<EarningRow, 'driver_amount_dzd' | 'purchase_amount_dzd'>>
  return {
    delivered: rows.length,
    earnedDzd: rows.reduce((sum, r) => sum + earningOf(r), 0),
    inProgress: inProgress.count ?? 0,
  }
}

/** Gains des 4 dernières semaines, par jour et par semaine (RLS : ses courses). */
export async function getDriverEarnings(supabase: SupabaseClient, userId: string, now: Date): Promise<EarningsSummary> {
  const { data } = await supabase
    .from('orders')
    .select('delivered_at, driver_amount_dzd, purchase_amount_dzd')
    .eq('driver_id', userId)
    .eq('status', 'delivered')
    .gte('delivered_at', earningsSince(now))
  return summarizeEarnings((data ?? []) as EarningRow[], now)
}

/** Documents déjà déposés par le livreur (RLS Storage : son dossier). */
export async function getMyDocuments(supabase: SupabaseClient, driverId: string): Promise<DocumentType[]> {
  const { data } = await supabase.storage.from(DRIVER_DOCS_BUCKET).list(driverId)
  const names = new Set((data ?? []).map((f) => f.name))
  return DOCUMENT_TYPES.filter((d) => names.has(d))
}
