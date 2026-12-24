'use client'

import {
  BarChart3,
  Bike,
  Coins,
  History,
  Trophy,
  ListOrdered,
  Wallet,
  LayoutDashboard,
  type LucideIcon,
  Users,
  MapPinned,
  MessageCircle,
  Package,
  Send,
  ReceiptText,
  Settings,
  Shield,
  ShoppingBag,
  Store,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useT } from '@/components/i18n/LocaleProvider'
import { useCart } from '@/hooks/useCart'
import type { NavLink } from '@/lib/auth/roles'
import { cartCount } from '@/lib/cart'

const ICONS: Record<string, LucideIcon> = {
  '/': Store,
  '/cart': ShoppingBag,
  '/envoyer': Send,
  '/boutique': LayoutDashboard,
  '/boutique/orders': ReceiptText,
  '/boutique/products': Package,
  '/boutique/settings': Settings,
  '/boutique/stats': BarChart3,
  '/livreur': Bike,
  '/livreur/historique': History,
  '/livreur/gains': Wallet,
  '/classement': Trophy,
  '/orders': ListOrdered,
  '/livreur/offers': MapPinned,
  '/admin': Shield,
  '/admin/comptes': Users,
  '/admin/messages': MessageCircle,
  '/admin/points': Coins,
  '/admin/stats': BarChart3,
}

function useActive(links: NavLink[]) {
  const pathname = usePathname()
  // Le lien actif est le plus long préfixe qui correspond (/boutique/products avant /boutique)
  return links
    .filter((l) => pathname === l.href || (l.href !== '/' && pathname.startsWith(`${l.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href
}

function Badge({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <span className="absolute -top-1 -end-1 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-fg tabular-nums">
      {count}
    </span>
  )
}

/** Menu du haut (ordinateur et tablette) : pastilles, la page ouverte en avant. */
export function NavLinks({ links }: { links: NavLink[] }) {
  const active = useActive(links)
  const count = cartCount(useCart())
  const t = useT()

  return (
    <nav aria-label={t('Menu principal')} className="hidden items-center gap-1 rounded-full neu-inset p-1.5 text-sm lg:flex">
      {links.map((l) => {
        const on = l.href === active
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={on ? 'page' : undefined}
            className={`relative inline-flex min-h-10 items-center rounded-full px-4 font-medium transition ${
              on ? 'bg-brand text-brand-fg shadow-soft' : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white'
            }`}
          >
            {t(l.label)}
            {l.href === '/cart' && <Badge count={count} />}
          </Link>
        )
      })}
    </nav>
  )
}

/** Barre d'onglets en bas de l'écran sur téléphone, comme une app. */
export function BottomTabs({ links }: { links: NavLink[] }) {
  const active = useActive(links)
  const count = cartCount(useCart())
  const t = useT()
  if (links.length < 2) return null

  return (
    <nav
      aria-label={t('Menu')}
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 flex print:hidden justify-around rounded-[1.75rem] bg-card p-1.5 shadow-lift mx-auto max-w-xl lg:hidden"
    >
      {links.map((l) => {
        const on = l.href === active
        const Icon = ICONS[l.href] ?? Store
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={on ? 'page' : undefined}
            className={`group flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[1.25rem] text-[0.6875rem] font-semibold tracking-tight transition min-[375px]:text-xs min-[375px]:tracking-normal ${
              on ? 'font-bold text-link' : 'text-zinc-500'
            }`}
          >
            <span className={`relative grid h-8 w-12 place-items-center rounded-full transition ${on ? 'bg-brand text-brand-fg' : 'group-hover:bg-brand-soft'}`}>
              <Icon aria-hidden className="h-5 w-5" strokeWidth={on ? 2.4 : 2} />
              {l.href === '/cart' && <Badge count={count} />}
            </span>
            <span className="max-w-full truncate">{t(l.short ?? l.label)}</span>
          </Link>
        )
      })}
    </nav>
  )
}
