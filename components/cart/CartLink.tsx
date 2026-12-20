'use client'

import Link from 'next/link'
import { useCart } from '@/hooks/useCart'
import { cartCount } from '@/lib/cart'

export function CartLink() {
  const count = cartCount(useCart())
  return (
    <Link
      href="/cart"
      className="rounded-full border border-zinc-300 px-3 py-1 text-sm font-medium hover:border-emerald-600 dark:border-zinc-700"
    >
      Panier{count > 0 ? ` (${count})` : ''}
    </Link>
  )
}
