import { LogOut } from 'lucide-react'
import Link from 'next/link'
import { signOut } from '@/app/(auth)/actions'
import { RoleLive } from '@/components/live/RoleLive'
import { homeFor, ROLE_THEME } from '@/lib/auth/roles'
import { createServerSupabase } from '@/lib/supabase/server'
import type { Role } from '@/lib/types'
import { BottomTabs, NavLinks } from './NavLinks'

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

/** Logo : pastille à la couleur du rôle + nom en police d'affichage. */
export function Logo({ label }: { label?: string | null }) {
  return (
    <span className="flex items-center gap-2.5">
      <span aria-hidden className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-brand-fg shadow-sm">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 7h11l5 5v5h-3" />
          <path d="M4 7v10h3" />
          <circle cx="8.5" cy="17.5" r="2" />
          <circle cx="15.5" cy="17.5" r="2" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-lg font-bold tracking-tight">Livraisent</span>
        {label && <span className="mt-0.5 text-[11px] font-medium text-zinc-500">{label}</span>}
      </span>
    </span>
  )
}

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?'
  )
}

/** Barre du haut : verre dépoli collant ; menu, couleur et accueil changent selon le rôle. */
export async function AppHeader() {
  const viewer = await getViewer()
  const theme = ROLE_THEME[viewer?.role ?? 'visitor']

  return (
    <>
      <header
        className="sticky top-0 z-40 border-b border-black/5 bg-surface/80 backdrop-blur-xl dark:border-white/10"
        data-role={viewer?.role ?? 'visitor'}
      >
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-4">
          <Link href={viewer ? homeFor(viewer.role) : '/'} aria-label="Accueil Livraisent">
            <Logo label={theme.label} />
          </Link>
          <NavLinks links={theme.links} />
          <div className="flex items-center gap-2 text-sm">
            {viewer ? (
              <>
                <span className="text-zinc-500">
                  <RoleLive role={viewer.role} />
                </span>
                <span
                  title={viewer.name}
                  className="hidden h-9 w-9 place-items-center rounded-full bg-brand-soft text-xs font-bold text-link sm:grid"
                >
                  {initials(viewer.name)}
                </span>
                <form action={signOut}>
                  <button
                    type="submit"
                    aria-label="Déconnexion"
                    title="Déconnexion"
                    className="grid h-10 w-10 place-items-center rounded-full text-zinc-500 transition hover:bg-black/5 hover:text-zinc-900 dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    <LogOut aria-hidden className="h-[18px] w-[18px]" />
                  </button>
                </form>
              </>
            ) : (
              <>
                <Link href="/login" className="inline-flex min-h-10 items-center rounded-full px-4 font-semibold hover:bg-black/5 dark:hover:bg-white/10">
                  Connexion
                </Link>
                <Link href="/signup" className="btn-primary min-h-10 px-4 text-sm whitespace-nowrap">
                  <span className="sm:hidden">S’inscrire</span>
                  <span className="hidden sm:inline">Créer un compte</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      <BottomTabs links={theme.links} />
    </>
  )
}

/** Affichée le temps de lire la session (même hauteur, pas de saut de mise en page). */
export function AppHeaderFallback() {
  return (
    <header className="sticky top-0 z-40 border-b border-black/5 bg-surface/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center px-4">
        <Logo />
      </div>
    </header>
  )
}
