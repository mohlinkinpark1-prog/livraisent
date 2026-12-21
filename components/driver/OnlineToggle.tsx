'use client'

import { useEffect, useState, useTransition } from 'react'
import { setOnline } from '@/app/actions/driver'
import { errorBox } from '@/components/shop/boutique-ui'
import { startHeartbeat } from '@/lib/geo/heartbeat'
import { useT } from '@/components/i18n/LocaleProvider'

/**
 * Interrupteur « En ligne ». En ligne, la position est envoyée toutes les 30 s
 * tant que cette page reste ouverte.
 */
export function OnlineToggle({ driverId, isOnline }: { driverId: string; isOnline: boolean }) {
  const t = useT()
  const [error, setError] = useState<string | null>(null)
  const [gpsDenied, setGpsDenied] = useState(false)
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    if (!isOnline) return
    return startHeartbeat(driverId, { immediate: true })
  }, [driverId, isOnline])

  function toggle() {
    setError(null)
    startTransition(async () => {
      if (!isOnline && 'geolocation' in navigator) {
        // Demande l'accès au GPS au moment du clic, pour que le navigateur affiche sa question
        navigator.geolocation.getCurrentPosition(
          () => setGpsDenied(false),
          (e) => setGpsDenied(e.code === e.PERMISSION_DENIED),
        )
      }
      const result = await setOnline(!isOnline)
      if (result.error) setError(result.error)
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={isOnline}
        disabled={pending}
        onClick={toggle}
        className={`flex min-h-16 items-center justify-between gap-3 rounded-xl px-4 py-3 text-start text-lg font-semibold disabled:opacity-60 ${
          isOnline ? 'bg-green-700 text-white dark:bg-green-800' : 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200'
        }`}
      >
        <span>{isOnline ? t('En ligne : vous recevez des courses') : t('Hors ligne')}</span>
        <span className="text-sm underline">{pending ? '…' : isOnline ? t('Passer hors ligne') : t('Passer en ligne')}</span>
      </button>
      {isOnline && gpsDenied && (
        <p role="alert" className={errorBox}>
          {t('Autorisez la localisation dans votre navigateur : sans elle, les boutiques et les clients ne vous voient pas sur la carte.')}
        </p>
      )}
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
    </div>
  )
}
