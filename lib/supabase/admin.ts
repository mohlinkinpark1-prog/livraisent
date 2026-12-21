import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { supabaseEnv } from './env'

/**
 * Client service role : ignore la RLS. Uniquement côté serveur, pour les
 * tâches système (notifications, administration). Jamais dans un composant client.
 */
export function createAdminClient() {
  const { url } = supabaseEnv()
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY manquante')
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
