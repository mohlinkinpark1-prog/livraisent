'use client'

import { useState, useTransition } from 'react'
import { checkPromoCode } from '@/app/actions/promo'
import { useT } from '@/components/i18n/LocaleProvider'
import { formatDzd } from '@/lib/money'
import type { Reward } from '@/lib/queries/referral'

export type AppliedPromo = { code: string; discountDzd: number }

/** Code promo facultatif : vérifié tout de suite, puis de nouveau à l'envoi. */
export function PromoField({
  promo,
  onChange,
  rewards = [],
}: {
  promo: AppliedPromo | null
  onChange: (promo: AppliedPromo | null) => void
  /** Réductions de parrainage pas encore utilisées. */
  rewards?: Reward[]
}) {
  const t = useT()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  if (promo) {
    return (
      <p className="flex items-center justify-between gap-3 rounded-lg bg-brand-soft px-3 py-2 text-sm">
        <span>
          {t('Code {code} : jusqu’à {amount} de réduction sur la livraison', { code: promo.code, amount: formatDzd(promo.discountDzd, t) })}
        </span>
        <button type="button" onClick={() => onChange(null)} className="min-h-11 px-2 text-link underline">
          {t('Retirer')}
        </button>
      </p>
    )
  }

  function apply() {
    setError(null)
    startTransition(async () => {
      const result = await checkPromoCode(code)
      if ('error' in result) setError(result.error)
      else onChange({ code: code.replace(/\s/g, '').toUpperCase(), discountDzd: result.discountDzd })
    })
  }

  return (
    <div className="flex flex-col gap-1">
      {rewards[0] && (
        <button
          type="button"
          onClick={() => onChange({ code: rewards[0].code, discountDzd: rewards[0].discount_dzd })}
          className="btn-ghost mb-2 self-start"
        >
          {t('Utiliser ma réduction de parrainage ({amount})', { amount: formatDzd(rewards[0].discount_dzd, t) })}
        </button>
      )}
      <label htmlFor="promo" className="text-sm">
        {t('Code promo (facultatif)')}
      </label>
      <div className="flex gap-2">
        <input
          id="promo"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            if (code.trim()) apply()
          }}
          maxLength={40}
          autoCapitalize="characters"
          autoComplete="off"
          aria-invalid={error !== null}
          className="min-w-0 flex-1 border bg-surface px-4 py-3 text-base uppercase"
        />
        <button type="button" onClick={apply} disabled={pending || !code.trim()} className="btn-ghost">
          {pending ? '…' : t('Appliquer')}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {t(error)}
        </p>
      )}
    </div>
  )
}
