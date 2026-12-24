'use client'

import { HandCoins } from 'lucide-react'
import { useState, useTransition } from 'react'
import { confirmShopPayment } from '@/app/actions/cash'
import { useT } from '@/components/i18n/LocaleProvider'
import { formatDzd } from '@/lib/money'
import { errorBox, primaryButton } from './boutique-ui'

/** « J'ai reçu 1 370 DA » : l'argent n'est plus dû par le livreur. */
export function ConfirmPaymentButton({ orderIds, amountDzd, label = 'J’ai reçu {amount}' }: { orderIds: string[]; amountDzd: number; label?: string }) {
  const t = useT()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const amount = formatDzd(amountDzd, t)
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(t('Confirmer que {amount} ont bien été remis en espèces ?', { amount }))) return
          setError(null)
          startTransition(async () => {
            const result = await confirmShopPayment(orderIds)
            if (result.error) setError(result.error)
          })
        }}
        className={`${primaryButton} min-h-11`}
      >
        <HandCoins aria-hidden className="h-5 w-5" />
        {pending ? t('Enregistrement…') : t(label, { amount })}
      </button>
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
    </div>
  )
}
