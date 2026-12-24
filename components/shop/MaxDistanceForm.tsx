'use client'

import { useState, useTransition } from 'react'
import { setMaxDistance } from '@/app/actions/shop'
import { useT } from '@/components/i18n/LocaleProvider'
import { errorBox, inputClass, primaryButton } from './boutique-ui'

/** Zone de livraison : distance maximum, vide = pas de limite. */
export function MaxDistanceForm({ initial }: { initial: number | null }) {
  const t = useT()
  const [km, setKm] = useState(initial ? String(initial) : '')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()

  return (
    <form
      className="card flex flex-col gap-3 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        setSaved(false)
        startTransition(async () => {
          const res = await setMaxDistance(km.trim() ? Number(km) : null)
          if (res.error) setError(res.error)
          else setSaved(true)
        })
      }}
    >
      <h2 className="text-lg font-bold">{t('Zone de livraison')}</h2>
      <label className="flex flex-col gap-1 text-sm">
        {t('Distance maximum (km)')}
        <input type="number" inputMode="numeric" min={1} max={200} value={km} onChange={(e) => setKm(e.target.value)} className={inputClass} />
      </label>
      <p className="text-sm text-zinc-500">{t('Laissez vide pour livrer partout. Un client plus loin ne peut pas commander.')}</p>
      <div className="flex items-center gap-2">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? t('Enregistrement…') : t('Enregistrer la zone')}
        </button>
        {saved && <span className="text-sm text-link">{t('Enregistré')}</span>}
      </div>
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
    </form>
  )
}
