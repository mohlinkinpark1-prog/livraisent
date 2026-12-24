'use client'

import { useState, useTransition } from 'react'
import { setShopOpen } from '@/app/actions/shop'
import { errorBox } from './boutique-ui'
import { SwitchCard } from './SwitchCard'
import { useT } from '@/components/i18n/LocaleProvider'

/** Interrupteur ouvert / fermé : fermée, la boutique ne reçoit pas de commande. */
export function OpenToggle({ isOpen }: { isOpen: boolean }) {
  const t = useT()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <div className="flex flex-col gap-2">
      <SwitchCard
        on={isOpen}
        pending={pending}
        title={isOpen ? t('Boutique ouverte : vous recevez des commandes') : t('Boutique fermée : aucune commande possible')}
        action={isOpen ? t('Fermer') : t('Ouvrir')}
        onToggle={() => {
          setError(null)
          startTransition(async () => {
            const result = await setShopOpen(!isOpen)
            if (result.error) setError(result.error)
          })
        }}
      />
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
    </div>
  )
}
