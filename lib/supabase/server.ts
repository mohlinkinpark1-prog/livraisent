import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { io } from 'next/cache'
import { cookies } from 'next/headers'
import { supabaseEnv } from './env'

/** Client Supabase pour Server Components, Server Actions et Route Handlers. */
export async function createServerSupabase() {
  // supabase-js lit l'heure (Date.now) pour vérifier la session : avec Cache
  // Components, io() garde ces lectures hors du prérendu (immédiat en requête).
  await io()
  const { url, key } = supabaseEnv()
  const cookieStore = await cookies()
  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options)
          }
        } catch {
          // Appelé depuis un Server Component : écriture impossible, le proxy
          // rafraîchit déjà la session à chaque requête.
        }
      },
    },
  })
}
