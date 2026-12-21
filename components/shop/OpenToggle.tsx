'use client'

import { useState, useTransition } from 'react'
import { setShopOpen } from '@/app/actions/shop'
import { errorBox } from './boutique-ui'
import { useT } from '@/components/i18n/LocaleProvider'

/** Interrupteur ouvert / fermé : fermée, la boutique ne reçoit pas de commande. */
export function OpenToggle({ isOpen }: { isOpen: boolean }) {
  const t = useT()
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
        className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-start font-medium disabled:opacity-60 ${
          isOpen ? 'bg-green-700 text-white dark:bg-green-800' : 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200'
        }`}
      >
        <span>{isOpen ? t('Boutique ouverte : vous recevez des commandes') : t('Boutique fermée : aucune commande possible')}</span>
        <span className="text-sm underline">{pending ? '…' : isOpen ? t('Fermer') : t('Ouvrir')}</span>
      </button>
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
    </div>
  )
}
