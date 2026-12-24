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
      className="chip"
    >
      <ShoppingBag aria-hidden className="h-4 w-4" />
      {t('Panier')}{count > 0 ? ` (${count})` : ''}
    </Link>
  )
}
