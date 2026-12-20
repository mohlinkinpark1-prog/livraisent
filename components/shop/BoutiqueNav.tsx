import Link from 'next/link'

const LINKS = [
  { href: '/boutique', label: 'Tableau de bord' },
  { href: '/boutique/products', label: 'Produits' },
  { href: '/boutique/settings', label: 'Réglages' },
] as const

export function BoutiqueNav({ current }: { current: (typeof LINKS)[number]['href'] }) {
  return (
    <nav aria-label="Espace boutique" className="flex flex-wrap gap-2 text-sm">
      {LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={l.href === current ? 'page' : undefined}
          className={`rounded-full px-3 py-1 ${
            l.href === current
              ? 'bg-emerald-600 text-white'
              : 'border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800'
          }`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  )
}
