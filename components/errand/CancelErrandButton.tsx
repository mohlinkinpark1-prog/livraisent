'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { cancelErrand } from '@/lib/orders/create-errand'

/** Le client annule sa livraison libre tant qu'aucun livreur ne l'a prise. */
export function CancelErrandButton({ orderId }: { orderId: string }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm('Annuler cette livraison ?')) return
          setError(null)
          startTransition(async () => {
            const r = await cancelErrand(orderId)
            if (r.error) setError(r.error)
            router.refresh()
          })
        }}
        className="btn-ghost self-start"
      >
        {pending ? 'Annulation…' : 'Annuler la livraison'}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}
