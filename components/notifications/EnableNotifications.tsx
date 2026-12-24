'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { pushSupport, type PushSupport } from '@/lib/notifications/ios'
import { useT } from '@/components/i18n/LocaleProvider'

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY

type State = 'loading' | 'off' | 'on' | 'denied' | 'working'

const noSubscribe = () => () => {}

/** Brave bloque le service push de Google tant que l'option n'est pas activée. */
export const BRAVE_PUSH_HELP =
  'Sur Brave, ouvrez brave://settings/privacy, activez « Utiliser les services Google pour la messagerie push », relancez Brave puis réessayez.'

export async function isBrave(nav: Navigator = navigator): Promise<boolean> {
  const brave = (nav as Navigator & { brave?: { isBrave?: () => Promise<boolean> } }).brave
  try {
    return typeof brave?.isBrave === 'function' ? await brave.isBrave() : false
  } catch {
    return false
  }
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(padded)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function saveDevice(sub: PushSubscription): Promise<void> {
  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(sub.toJSON()),
  })
  if (!res.ok) throw new Error('Appareil non enregistré')
}

/**
 * Bouton « Activer les notifications » : demande la permission, abonne
 * l'appareil et l'enregistre côté serveur. Sur iPhone pas installé, explique
 * comment ajouter l'app à l'écran d'accueil.
 */
export function EnableNotifications({ reason }: { reason: string }) {
  const t = useT()
  // null côté serveur, détecté côté navigateur (pas de décalage à l'hydratation)
  const support = useSyncExternalStore<PushSupport | null>(noSubscribe, pushSupport, () => null)
  const [state, setState] = useState<State>('loading')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (support !== 'ok') return
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        if (Notification.permission === 'denied') return setState('denied')
        if (!sub || Notification.permission !== 'granted') return setState('off')
        setState('on')
        // Le compte a pu changer sur cet appareil : on le rattache à la personne connectée
        void saveDevice(sub).catch(() => {})
      })
      .catch(() => setState('off'))
  }, [support])

  if (!VAPID_PUBLIC_KEY || support === null || support === 'unsupported') return null

  if (support === 'ios-needs-install') {
    return (
      <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm">
        {t('Pour recevoir les notifications sur iPhone : touchez Partager puis « Sur l’écran d’accueil », ouvrez Wassalli depuis l’icône, puis activez les notifications.')}
      </p>
    )
  }

  if (state === 'on' || state === 'loading') return null

  if (state === 'denied') {
    return (
      <p className="rounded-lg bg-zinc-100 px-3 py-2 text-sm text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
        {t('Notifications bloquées : autorisez-les dans les réglages du navigateur pour ce site.')}
      </p>
    )
  }

  async function enable() {
    setError(null)
    setState('working')
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off')
        return
      }
      const reg = await navigator.serviceWorker.ready
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY!) }))
      await saveDevice(sub)
      setState('on')
    } catch {
      setError((await isBrave()) ? BRAVE_PUSH_HELP : 'Impossible d’activer les notifications sur cet appareil, réessayez.')
      setState('off')
    }
  }

  return (
    <div className="flex flex-col gap-2 card p-4">
      <p className="text-sm">{t(reason)}</p>
      <button
        type="button"
        onClick={enable}
        disabled={state === 'working'}
        className="btn-ghost"
      >
        {state === 'working' ? t('Activation…') : t('Activer les notifications')}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {t(error)}
        </p>
      )}
    </div>
  )
}
