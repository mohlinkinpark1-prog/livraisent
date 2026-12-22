'use client'

import { X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { cancelOrder } from '@/app/actions/cancel-order'
import { useT } from '@/components/i18n/LocaleProvider'

/** Le client annule : une commande pas encore acceptée, ou une livraison libre pas encore prise. */
export function CancelOrderButton({ orderId, kind }: { orderId: string; kind: 'shop' | 'errand' }) {
  const t = useT()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const errand = kind === 'errand'
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(t(errand ? 'Annuler cette livraison ?' : 'Annuler cette commande ?'))) return
          setError(null)
          startTransition(async () => {
            const r = await cancelOrder(orderId, kind)
            if (r.error) setError(r.error)
            router.refresh()
          })
        }}
        className="btn-ghost self-start"
      >
        <X aria-hidden className="h-5 w-5" />
        {pending ? t('Annulation…') : t(errand ? 'Annuler la livraison' : 'Annuler la commande')}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {t(error)}
        </p>
      )}
    </div>
  )
}
