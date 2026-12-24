'use client'

import { Minus, Plus } from 'lucide-react'
import type { CartLine } from '@/lib/cart'
import { useT } from '@/components/i18n/LocaleProvider'
import { formatDzd } from '@/lib/money'

const btn = 'grid h-11 w-11 place-items-center rounded-full text-link transition hover:bg-card active:scale-95'

export function CartLineRow({ line, onQuantity }: { line: CartLine; onQuantity: (q: number) => void }) {
  const t = useT()
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 py-4">
      <span className="leading-snug font-semibold"><bdi>{line.name}</bdi></span>
      <span className="text-end text-lg font-bold tabular-nums">{formatDzd(line.priceDzd * line.quantity, t)}</span>
      <span className="text-sm text-zinc-500">{t('{price} l’unité', { price: formatDzd(line.priceDzd, t) })}</span>
      <div className="flex items-center rounded-full bg-brand-soft">
        <button type="button" className={btn} onClick={() => onQuantity(line.quantity - 1)} aria-label={t('Retirer un {name}', { name: line.name })}>
          <Minus aria-hidden className="h-5 w-5" />
        </button>
        <span className="min-w-7 text-center font-bold tabular-nums" aria-label={t('Quantité')}>{line.quantity}</span>
        <button type="button" className={btn} onClick={() => onQuantity(line.quantity + 1)} aria-label={t('Ajouter un {name}', { name: line.name })}>
          <Plus aria-hidden className="h-5 w-5" />
        </button>
      </div>
    </li>
  )
}
