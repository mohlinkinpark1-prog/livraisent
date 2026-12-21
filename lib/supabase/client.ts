import { createBrowserClient as createSsrBrowserClient } from '@supabase/ssr'
import { isNativeApp } from '@/lib/native/app'
import { backgroundFetch } from '@/lib/native/background-fetch'
import { supabaseEnv } from './env'

/** Client Supabase pour les composants client (session dans les cookies). */
export function createBrowserClient() {
  const { url, key } = supabaseEnv()
  return createSsrBrowserClient(url, key, isNativeApp() ? { global: { fetch: backgroundFetch } } : undefined)
}
