import 'server-only'
import { notFound, redirect } from 'next/navigation'
import { createServerSupabase } from '@/lib/supabase/server'
import type { Profile, Role } from '@/lib/types'

/**
 * À appeler en tête de chaque page ou action d'un espace réservé.
 * Non connecté → /login?next=… ; mauvais rôle ou compte désactivé → 404.
 */
export async function requireRole(role: Role | Role[], next = '/'): Promise<Profile> {
  const allowed = Array.isArray(role) ? role : [role]
  const supabase = await createServerSupabase()

  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) {
    redirect(`/login?next=${encodeURIComponent(next)}`)
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role, full_name, phone, is_active')
    .eq('id', userId)
    .maybeSingle<Profile>()

  if (!profile || !profile.is_active || !allowed.includes(profile.role)) {
    notFound()
  }
  return profile
}
