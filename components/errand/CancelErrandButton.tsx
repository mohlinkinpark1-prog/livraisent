'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { cancelErrand } from '@/lib/orders/create-errand'
import { useT } from '@/components/i18n/LocaleProvider'

/** Le client annule sa livraison libre tant qu'aucun livreur ne l'a prise. */
export function CancelErrandButton({ orderId }: { orderId: string }) {
  const t = useT()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(t('Annuler cette livraison ?'))) return
          setError(null)
          startTransition(async () => {
            const r = await cancelErrand(orderId)
            if (r.error) setError(r.error)
            router.refresh()
          })
        }}
        className="btn-ghost self-start"
      >
        {pending ? t('Annulation…') : t('Annuler la livraison')}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {t(error)}
        </p>
      )}
    </div>
  )
}
