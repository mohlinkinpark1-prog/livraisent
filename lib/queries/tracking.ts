import type { SupabaseClient } from '@supabase/supabase-js'
import type { OrderStatus } from '@/lib/types'

/** Ce que voit la personne qui reçoit un colis, sans compte (0055) : ni adresse, ni téléphone, ni code. */
export type ParcelTracking = {
  status: OrderStatus
  scheduled_for: string | null
  /** Le livreur fait une autre livraison sur le même trajet : l'heure d'arrivée est moins sûre. */
  shared: boolean
  sender: string | null
  driver: string | null
  vehicle: string | null
  position: { lat: number; lng: number; accuracy_m: number | null; updated_at: string } | null
  km_left: number | null
}

const TOKEN = /^[0-9a-f]{32}$/

/** null si le lien est faux, remplacé, ou fini depuis 24 h. */
export async function trackParcel(supabase: SupabaseClient, token: string): Promise<ParcelTracking | null> {
  if (!TOKEN.test(token)) return null
  const { data, error } = await supabase.rpc('track_parcel', { p_token: token })
  if (error) throw new Error(`Suivi indisponible : ${error.message}`)
  return (data as ParcelTracking | null) ?? null
}

/** Secret du lien de suivi, pour l'expéditeur seulement (RLS). */
export async function getTrackingToken(supabase: SupabaseClient, orderId: string): Promise<string | null> {
  const { data } = await supabase.from('tracking_links').select('token').eq('order_id', orderId).maybeSingle<{ token: string }>()
  return data?.token ?? null
}

/** Vitesse moyenne en ville, arrêts compris : une estimation, pas une promesse. */
const KM_PER_HOUR = 20

/** Minutes qui restent, arrondies à 5 minutes au-delà de 10. */
export function minutesLeft(km: number): number {
  const min = Math.max(2, Math.ceil((km / KM_PER_HOUR) * 60))
  return min <= 10 ? min : Math.ceil(min / 5) * 5
}
