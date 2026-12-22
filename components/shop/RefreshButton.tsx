'use client'

import { RefreshCw } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { secondaryButton } from './boutique-ui'
import { useT } from '@/components/i18n/LocaleProvider'

/** Recharge la liste à la main (en plus du direct, si la connexion a sauté). */
export function RefreshButton() {
  const t = useT()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  return (
    <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())} className={`${secondaryButton} min-h-11`}>
      <RefreshCw aria-hidden className={`h-4 w-4 ${pending ? 'animate-spin' : ''}`} />
      {pending ? t('Actualisation…') : t('Actualiser')}
    </button>
  )
}
