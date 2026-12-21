import { describe, expect, it } from 'vitest'
import { pushSupport } from '@/lib/notifications/ios'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
const IPAD_DESKTOP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'

const env = (o: Partial<Parameters<typeof pushSupport>[0]>) => ({
  userAgent: ANDROID,
  maxTouchPoints: 5,
  standalone: false,
  hasPushManager: true,
  hasServiceWorker: true,
  hasNotification: true,
  ...o,
})

describe('prise en charge des notifications', () => {
  it('iPhone Safari pas installé → il faut l’ajouter à l’écran d’accueil', () => {
    expect(pushSupport(env({ userAgent: IPHONE, hasPushManager: false, hasNotification: false }))).toBe('ios-needs-install')
  })

  it('iPhone installé → ok', () => {
    expect(pushSupport(env({ userAgent: IPHONE, standalone: true }))).toBe('ok')
  })

  it('iPad (se présente comme un Mac tactile) pas installé → à installer', () => {
    expect(pushSupport(env({ userAgent: IPAD_DESKTOP_UA, maxTouchPoints: 5 }))).toBe('ios-needs-install')
  })

  it('Android Chrome → ok', () => {
    expect(pushSupport(env({}))).toBe('ok')
  })

  it('navigateur sans push → non pris en charge', () => {
    expect(pushSupport(env({ hasPushManager: false }))).toBe('unsupported')
  })
})
