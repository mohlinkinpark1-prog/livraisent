import type { SupabaseClient } from '@supabase/supabase-js'

export type SavedAddress = {
  id: string
  label: string
  address: string
  lat: number
  lng: number
  /** Repère et photo de la porte (0054). */
  landmark?: string | null
  photo_path?: string | null
}
export const ADDRESS_COLUMNS = 'id, label, address, lat, lng, landmark, photo_path'

/** Adresses de la personne connectée (RLS) ; null sans connexion : rien à proposer d'enregistrer. */
export async function getSavedAddresses(supabase: SupabaseClient): Promise<SavedAddress[] | null> {
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return null
  const { data } = await supabase.from('saved_addresses').select(ADDRESS_COLUMNS).order('created_at')
  return (data ?? []) as SavedAddress[]
}
