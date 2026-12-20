import { createBrowserClient as createSsrBrowserClient } from '@supabase/ssr'
import { supabaseEnv } from './env'

/** Client Supabase pour les composants client (session dans les cookies). */
export function createBrowserClient() {
  const { url, key } = supabaseEnv()
  return createSsrBrowserClient(url, key)
}
