import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'

/** Lien de retour en haut d'une page (la flèche suit le sens de lecture). */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-link hover:underline">
      <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
      {label}
    </Link>
  )
}
