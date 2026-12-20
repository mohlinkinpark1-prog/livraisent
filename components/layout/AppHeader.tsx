import Link from 'next/link'
import { signOut } from '@/app/(auth)/actions'
import { homeFor, ROLE_THEME } from '@/lib/auth/roles'
import { createServerSupabase } from '@/lib/supabase/server'
import type { Role } from '@/lib/types'
import { RoleLive } from '@/components/live/RoleLive'
import { NavLinks } from './NavLinks'

type Viewer = { role: Role; name: string } | null

async function getViewer(): Promise<Viewer> {
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) return null
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name, is_active')
    .eq('id', userId)
    .maybeSingle<{ role: Role; full_name: string; is_active: boolean }>()
  if (!profile || !profile.is_active) return null
  return { role: profile.role, name: profile.full_name }
}

/** Barre du haut : menu, couleur et accueil changent selon le rôle connecté. */
export async function AppHeader() {
  const viewer = await getViewer()
  const theme = ROLE_THEME[viewer?.role ?? 'visitor']

  return (
    <header className="bg-brand text-brand-fg" data-role={viewer?.role ?? 'visitor'}>
      <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
        <div className="flex items-center gap-4">
          <Link href={viewer ? homeFor(viewer.role) : '/'} className="text-lg font-semibold">
            Livraisent
            {theme.label && <span className="ml-2 text-sm font-normal opacity-80">· {theme.label}</span>}
          </Link>
          <NavLinks links={theme.links} />
        </div>
        <div className="flex items-center gap-3 text-sm">
          {viewer ? (
            <>
              <RoleLive role={viewer.role} />
              {viewer.name && <span className="opacity-80">{viewer.name}</span>}
              <form action={signOut}>
                <button type="submit" className="rounded-full border border-white/40 px-3 py-1 hover:bg-white/10">
                  Déconnexion
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-full px-3 py-1 hover:bg-white/10">
                Connexion
              </Link>
              <Link href="/signup" className="rounded-full bg-white px-3 py-1 font-medium text-link hover:bg-brand-soft">
                Créer un compte
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

/** Affichée le temps de lire la session (même hauteur, pas de saut de mise en page). */
export function AppHeaderFallback() {
  return (
    <header className="bg-brand text-brand-fg">
      <div className="mx-auto flex w-full max-w-4xl items-center px-4 py-3">
        <span className="text-lg font-semibold">Livraisent</span>
      </div>
    </header>
  )
}
