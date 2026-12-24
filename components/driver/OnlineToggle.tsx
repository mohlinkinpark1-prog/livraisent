'use client'

import { useEffect, useState, useTransition } from 'react'
import { setOnline } from '@/app/actions/driver'
import { errorBox } from '@/components/shop/boutique-ui'
import { SwitchCard } from '@/components/shop/SwitchCard'
import { startHeartbeat } from '@/lib/geo/heartbeat'
import { startNativeHeartbeat, stopNativeHeartbeat } from '@/lib/geo/native-heartbeat'
import { nativePositionSource, openAppSettings } from '@/lib/geo/position-source'
import { isNativeApp, useNativeApp } from '@/lib/native/app'
import { useT } from '@/components/i18n/LocaleProvider'

/**
 * Interrupteur « En ligne ». En ligne, la position est envoyée toutes les 30 s
 * tant que cette page reste ouverte (navigateur), ou même écran éteint (app Android).
 */
export function OnlineToggle({ driverId, isOnline }: { driverId: string; isOnline: boolean }) {
  const t = useT()
  const [error, setError] = useState<string | null>(null)
  const [gpsDenied, setGpsDenied] = useState(false)
  const native = useNativeApp()
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    if (isNativeApp()) {
      if (!isOnline) return stopNativeHeartbeat()
      startNativeHeartbeat(driverId, {
        source: nativePositionSource({
          title: t('Vous êtes en ligne'),
          message: t('Wassalli utilise votre position pour vous proposer des courses.'),
        }),
        onError: () => setGpsDenied(true),
        onFix: () => setGpsDenied(false),
      })
      return // continue sur les autres pages, jusqu'au passage hors ligne
    }
    if (!isOnline) return
    return startHeartbeat(driverId, { immediate: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- t ne sert qu'au texte de la notification
  }, [driverId, isOnline])

  function toggle() {
    setError(null)
    startTransition(async () => {
      if (!isOnline && !isNativeApp() && 'geolocation' in navigator) {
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
      <SwitchCard
        on={isOnline}
        pending={pending}
        title={isOnline ? t('En ligne : vous recevez des courses') : t('Hors ligne')}
        action={isOnline ? t('Passer hors ligne') : t('Passer en ligne')}
        onToggle={toggle}
      />
      {native && !isOnline && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {t('En ligne, Wassalli utilise votre position même écran éteint ou app en arrière-plan, pour vous proposer des courses et montrer votre trajet au client. Hors ligne, le suivi s’arrête.')}
        </p>
      )}
      {native && isOnline && gpsDenied && (
        <div role="alert" className={`${errorBox} flex flex-col items-start gap-2`}>
          <p>{t('Localisation refusée ou GPS éteint : autorisez-la dans les réglages du téléphone.')}</p>
          <button type="button" onClick={openAppSettings} className="min-h-11 font-semibold underline">
            {t('Ouvrir les réglages')}
          </button>
        </div>
      )}
      {!native && isOnline && gpsDenied && (
        <p role="alert" className={errorBox}>
          {t('Autorisez la localisation dans votre navigateur pour apparaître sur la carte.')}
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
