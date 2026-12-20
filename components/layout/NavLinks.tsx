'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCart } from '@/hooks/useCart'
import type { NavLink } from '@/lib/auth/roles'
import { cartCount } from '@/lib/cart'

/** Menu de l'espace courant ; le lien de la page ouverte est mis en avant. */
export function NavLinks({ links }: { links: NavLink[] }) {
  const pathname = usePathname()
  const count = cartCount(useCart())
  // Le lien actif est le plus long préfixe qui correspond (/boutique/products avant /boutique)
  const active = links
    .filter((l) => pathname === l.href || (l.href !== '/' && pathname.startsWith(`${l.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href

  return (
    <nav aria-label="Menu principal" className="flex flex-wrap gap-1 text-sm">
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={l.href === active ? 'page' : undefined}
          className={`inline-flex min-h-11 items-center rounded-full px-3 hover:bg-white/10 ${l.href === active ? 'bg-white/20 font-medium' : ''}`}
        >
          {l.label}
          {l.href === '/cart' && count > 0 ? ` (${count})` : ''}
        </Link>
      ))}
    </nav>
  )
}
