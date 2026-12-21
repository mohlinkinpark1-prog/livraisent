'use client'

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
      className="rounded-full border border-zinc-300 px-3 py-1 text-sm font-medium hover:border-link dark:border-zinc-700"
    >
      {t('Panier')}{count > 0 ? ` (${count})` : ''}
    </Link>
  )
}
