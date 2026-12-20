import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Donne le jeton de la personne connectée au Realtime AVANT de s'abonner.
 * Sinon le canal peut rejoindre avec la seule clé publique : la RLS le traite
 * comme un visiteur et aucun changement n'arrive.
 */
export async function authRealtime(supabase: SupabaseClient): Promise<void> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (token) await supabase.realtime.setAuth(token)
}
