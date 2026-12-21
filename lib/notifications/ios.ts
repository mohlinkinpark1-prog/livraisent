export type PushSupport = 'ok' | 'ios-needs-install' | 'unsupported'

type Env = {
  userAgent: string
  maxTouchPoints: number
  standalone: boolean
  hasPushManager: boolean
  hasServiceWorker: boolean
  hasNotification: boolean
}

function isIos(userAgent: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod/.test(userAgent)) return true
  // iPadOS se présente comme un Mac, mais tactile
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1
}

/**
 * Sur iPhone et iPad, Safari n'autorise le Web Push que pour une app ajoutée
 * à l'écran d'accueil (iOS 16.4+).
 */
export function pushSupport(env: Env = currentEnv()): PushSupport {
  if (isIos(env.userAgent, env.maxTouchPoints) && !env.standalone) return 'ios-needs-install'
  if (!env.hasServiceWorker || !env.hasPushManager || !env.hasNotification) return 'unsupported'
  return 'ok'
}

function currentEnv(): Env {
  if (typeof window === 'undefined') {
    return { userAgent: '', maxTouchPoints: 0, standalone: false, hasPushManager: false, hasServiceWorker: false, hasNotification: false }
  }
  return {
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    standalone:
      window.matchMedia?.('(display-mode: standalone)').matches === true ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    hasPushManager: 'PushManager' in window,
    hasServiceWorker: 'serviceWorker' in navigator,
    hasNotification: 'Notification' in window,
  }
}
