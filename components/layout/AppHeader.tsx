import { LogOut } from 'lucide-react'
import Link from 'next/link'
import { SignOutForm } from '@/components/auth/SignOutForm'
import { LanguageSwitch } from '@/components/i18n/LanguageSwitch'
import { RoleLiveLazy as RoleLive } from '@/components/live/RoleLiveLazy'
import { getT } from '@/lib/i18n/server'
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

/** Logo Wassalli « Épingle vitesse » : repère de carte orange validé, filant vers la gauche. */
export function LogoMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 72" className={className} aria-hidden="true">
      <path d="M4 26 H18 M2 38 H16 M8 50 H20" fill="none" stroke="#FF5A1F" strokeWidth="5" strokeLinecap="round" opacity="0.75" />
      <path d="M46 4c-13.3 0-24 10.3-24 23.2C22 43.5 46 68 46 68s24-24.5 24-40.8C70 14.3 59.3 4 46 4z" fill="#FF5A1F" />
      <path d="M36 28l7.5 7.5L57 22" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Logo + nom (avec l'arabe) + nom de l'espace. */
export function Logo({ label }: { label?: string | null }) {
  return (
    <span className="flex shrink-0 items-center gap-2">
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span className="font-display text-lg max-[389px]:text-base font-extrabold italic tracking-tight whitespace-nowrap text-brand dark:text-white">
          Wassalli <span className="hidden text-sm font-bold sm:inline" lang="ar">وصّلي</span>
        </span>
        {label && <span className="mt-0.5 text-xs font-semibold text-accent-ink">{label}</span>}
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
  const t = await getT()
  const theme = ROLE_THEME[viewer?.role ?? 'visitor']

  return (
    <>
      <header
        className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur-xl print:hidden"
        data-role={viewer?.role ?? 'visitor'}
      >
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-2 max-[389px]:gap-1 px-3 sm:gap-4 sm:px-4">
          <Link href={viewer ? homeFor(viewer.role) : '/'} className="flex min-h-11 items-center">
            <span className="sr-only">{t('Accueil')} </span>
            <Logo label={theme.label ? t(theme.label) : null} />
          </Link>
          <NavLinks links={theme.links} />
          <div className="flex items-center gap-1 text-sm max-[389px]:gap-0">
            <LanguageSwitch />
            {viewer ? (
              <>
                <span className="text-zinc-500">
                  <RoleLive role={viewer.role} />
                </span>
                <Link
                  href="/compte"
                  aria-label={t('Mon compte')}
                  title={t('Mon compte')}
                  className="grid h-11 w-11 place-items-center rounded-full bg-brand text-sm font-bold text-brand-fg"
                >
                  {initials(viewer.name)}
                </Link>
                {/* sur téléphone, la déconnexion est dans « Mon compte » */}
                <SignOutForm className="hidden sm:block">
                  <button
                    type="submit"
                    aria-label={t('Déconnexion')}
                    title={t('Déconnexion')}
                    className="grid h-10 w-10 place-items-center rounded-full text-zinc-500 transition hover:bg-black/5 hover:text-zinc-900 dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    <LogOut aria-hidden className="h-[18px] w-[18px]" />
                  </button>
                </SignOutForm>
              </>
            ) : (
              <>
                <Link href="/login" className="inline-flex min-h-11 items-center rounded-full px-1.5 max-[389px]:px-1 max-[389px]:text-[0.8125rem] font-semibold whitespace-nowrap sm:px-2 hover:bg-black/5 dark:hover:bg-white/10">
                  {t('Connexion')}
                </Link>
                <Link href="/signup" className="btn-primary min-h-11 px-3 text-sm whitespace-nowrap max-[389px]:px-2.5 max-[389px]:text-[0.8125rem] max-[359px]:hidden sm:px-4">
                  <span className="sm:hidden">{t('S’inscrire')}</span>
                  <span className="hidden sm:inline">{t('Créer un compte')}</span>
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
    <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur-xl">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center px-4">
        <Logo />
      </div>
    </header>
  )
}
