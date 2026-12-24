'use client'

import type { CartLine } from '@/lib/cart'
import { useT } from '@/components/i18n/LocaleProvider'
import { formatDzd } from '@/lib/money'

const btn =
  'flex h-8 w-8 items-center justify-center rounded-full border border-zinc-300 text-lg leading-none hover:border-link dark:border-zinc-700'

export function CartLineRow({ line, onQuantity }: { line: CartLine; onQuantity: (q: number) => void }) {
  const t = useT()
  return (
    <li className="flex items-center gap-3 py-3">
      <div className="flex flex-1 flex-col">
        <span className="font-medium">{line.name}</span>
        <span className="text-sm text-zinc-500">{t('{price} l’unité', { price: formatDzd(line.priceDzd, t) })}</span>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" className={btn} onClick={() => onQuantity(line.quantity - 1)} aria-label={t('Retirer un {name}', { name: line.name })}>
          −
        </button>
        <span className="w-6 text-center tabular-nums" aria-label={t('Quantité')}>{line.quantity}</span>
        <button type="button" className={btn} onClick={() => onQuantity(line.quantity + 1)} aria-label={t('Ajouter un {name}', { name: line.name })}>
          +
        </button>
      </div>
      <span className="w-24 text-end font-semibold tabular-nums">{formatDzd(line.priceDzd * line.quantity, t)}</span>
    </li>
  )
}
