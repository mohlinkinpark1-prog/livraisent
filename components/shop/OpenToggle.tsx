'use client'

import { useState, useTransition } from 'react'
import { setShopOpen } from '@/app/actions/shop'
import { errorBox } from './boutique-ui'

/** Interrupteur ouvert / fermé : fermée, la boutique ne reçoit pas de commande. */
export function OpenToggle({ isOpen }: { isOpen: boolean }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={isOpen}
        disabled={pending}
        onClick={() => {
          setError(null)
          startTransition(async () => {
            const result = await setShopOpen(!isOpen)
            if (result.error) setError(result.error)
          })
        }}
        className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-left font-medium disabled:opacity-60 ${
          isOpen ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200'
        }`}
      >
        <span>{isOpen ? 'Boutique ouverte : vous recevez des commandes' : 'Boutique fermée : aucune commande possible'}</span>
        <span className="text-sm underline">{pending ? '…' : isOpen ? 'Fermer' : 'Ouvrir'}</span>
      </button>
      {error && (
        <p role="alert" className={errorBox}>
          {error}
        </p>
      )}
    </div>
  )
}
