'use client'

import { useState, useTransition } from 'react'
import { handleWhatsapp } from '@/app/actions/admin'
import { errorBox, secondaryButton } from '@/components/shop/boutique-ui'

/** Range les messages d'une personne dans « Traités ». */
export function HandleWhatsappButton({ ids }: { ids: string[] }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  return (
    <>
      <button type="button" disabled={pending} onClick={() => startTransition(async () => setError((await handleWhatsapp(ids)).error ?? null))} className={secondaryButton}>
        Marquer traité
      </button>
      {error && <p role="alert" className={errorBox}>{error}</p>}
    </>
  )
}
