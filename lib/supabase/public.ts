import { createClient } from '@supabase/supabase-js'
import { supabaseEnv } from './env'

/**
 * Client sans session, pour les données publiques (catalogue).
 * Soumis à la RLS comme un visiteur anonyme.
 */
export function createPublicSupabase() {
  const { url, key } = supabaseEnv()
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}
