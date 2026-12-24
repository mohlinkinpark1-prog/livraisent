'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { answerMissing } from '@/app/actions/missing'
import { useT } from '@/components/i18n/LocaleProvider'
import { formatDzd } from '@/lib/money'

/** La boutique n'a plus un produit : le client garde le reste ou annule. */
export function MissingQuestion({ orderId, names, newTotalDzd }: { orderId: string; names: string[]; newTotalDzd: number }) {
  const t = useT()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function answer(go: boolean) {
    if (!go && !window.confirm(t('Annuler cette commande ?'))) return
    setError(null)
    startTransition(async () => {
      const r = await answerMissing(orderId, go)
      if (r.error) setError(r.error)
      router.refresh()
    })
  }

  return (
    <section role="status" className="flex flex-col gap-3 rounded-2xl border-2 border-amber-500 p-4">
      <h2 className="text-lg font-bold">{t('La boutique n’a plus :')} <bdi>{names.join(', ')}</bdi></h2>
      <p className="text-sm">
        {t('Vous pouvez recevoir le reste pour {total}, livraison comprise. La boutique attend votre réponse.', { total: formatDzd(newTotalDzd, t) })}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => answer(true)} className="btn-primary">
          {t('Recevoir le reste')}
        </button>
        <button type="button" disabled={pending} onClick={() => answer(false)} className="btn-ghost">
          {t('Annuler la commande')}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {t(error)}
        </p>
      )}
    </section>
  )
}
