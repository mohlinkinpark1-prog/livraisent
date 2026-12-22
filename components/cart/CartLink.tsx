'use client'

import { ShoppingBag } from 'lucide-react'
import Link from 'next/link'
import { useCart } from '@/hooks/useCart'
import { useT } from '@/components/i18n/LocaleProvider'
import { cartCount } from '@/lib/cart'

export function CartLink() {
  const count = cartCount(useCart())
  const t = useT()
  return (
    <Link
      href="/cart"
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-zinc-300 px-3 py-1 text-sm font-medium hover:border-link dark:border-zinc-700"
    >
      <ShoppingBag aria-hidden className="h-4 w-4" />
      {t('Panier')}{count > 0 ? ` (${count})` : ''}
    </Link>
  )
}
