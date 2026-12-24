import type { SupabaseClient } from '@supabase/supabase-js'

export type SavedAddress = { id: string; label: string; address: string; lat: number; lng: number }

/** Adresses de la personne connectée (RLS) ; null sans connexion : rien à proposer d'enregistrer. */
export async function getSavedAddresses(supabase: SupabaseClient): Promise<SavedAddress[] | null> {
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return null
  const { data } = await supabase.from('saved_addresses').select('id, label, address, lat, lng').order('created_at')
  return (data ?? []) as SavedAddress[]
}
