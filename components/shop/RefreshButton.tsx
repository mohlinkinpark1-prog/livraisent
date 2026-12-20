'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { secondaryButton } from './boutique-ui'

/** Recharge la liste (le temps réel arrive avec la tâche 14). */
export function RefreshButton() {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  return (
    <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())} className={`${secondaryButton} min-h-11`}>
      {pending ? 'Actualisation…' : 'Actualiser'}
    </button>
  )
}
