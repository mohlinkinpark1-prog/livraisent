'use client'

import { TriangleAlert, Undo2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { failCourse, releaseCourse } from '@/app/actions/driver'
import { errorBox, inputClass, secondaryButton } from '@/components/shop/boutique-ui'
import { useT } from '@/components/i18n/LocaleProvider'

const REASONS = ['Client absent', 'Client injoignable', 'Adresse introuvable', 'Commande refusée par le client', 'Panne ou accident']

/**
 * Sortie de secours du livreur. Avant la récupération il rend la course aux
 * autres livreurs ; après, il déclare la livraison impossible avec un motif.
 */
export function StopCourse({ orderId, canRelease }: { orderId: string; canRelease: boolean }) {
  const t = useT()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function release() {
    if (!window.confirm(t('Rendre cette course ? Un autre livreur pourra la prendre.'))) return
    setError(null)
    startTransition(async () => {
      const r = await releaseCourse(orderId) // redirige vers les courses si tout va bien
      if (r?.error) setError(r.error)
    })
  }

  function fail() {
    setError(null)
    startTransition(async () => {
      const r = await failCourse(orderId, reason)
      if (r.error) setError(r.error)
      else router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-2">
      {canRelease ? (
        <button type="button" disabled={pending} onClick={release} className="btn-ghost">
          <Undo2 aria-hidden className="h-5 w-5" />
          {pending ? t('Enregistrement…') : t('Rendre la course')}
        </button>
      ) : !open ? (
        <button type="button" onClick={() => setOpen(true)} className="btn-ghost">
          <TriangleAlert aria-hidden className="h-5 w-5" />
          {t('Livraison impossible')}
        </button>
      ) : (
        <form
          className="card flex flex-col gap-3 p-4"
          onSubmit={(e) => {
            e.preventDefault()
            fail()
          }}
        >
          <h2 className="text-lg font-bold">{t('Que s’est-il passé ?')}</h2>
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => (
              <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)} className={`${secondaryButton} min-h-11 aria-pressed:border-link aria-pressed:font-semibold`}>
                {t(r)}
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-sm">
            {t('Motif (le client le verra)')}
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} required className={inputClass} />
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className="min-h-11 rounded-lg bg-red-700 px-4 font-medium text-white hover:bg-red-800 disabled:opacity-60">
              {pending ? t('Enregistrement…') : t('Arrêter la course')}
            </button>
            <button type="button" onClick={() => setOpen(false)} className={`${secondaryButton} min-h-11`}>
              {t('Retour')}
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
    </div>
  )
}
