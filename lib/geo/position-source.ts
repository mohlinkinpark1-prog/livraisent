import type { BackgroundGeolocationPlugin } from '@capacitor-community/background-geolocation'
import { registerPlugin } from '@capacitor/core'
import { browserPositionSource, type PositionSource } from '@/lib/geo/position-sender'
import { isNativeApp } from '@/lib/native/app'

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation')

export const GPS_DENIED = 'Localisation refusée ou GPS éteint : autorisez-la dans les réglages du téléphone.'
const RETRY_MS = 1_000
const MAX_TRIES = 5

/** Texte de la notification permanente qu'Android impose pendant le suivi. */
export type TrackingNotice = { title: string; message: string }

/** Position suivie par le téléphone, même écran éteint ou dans une autre app. */
export function nativePositionSource(notice: TrackingNotice): PositionSource {
  return {
    watch(cb, onError) {
      let stopped = false
      let denied = false
      let watcherId: string | undefined
      let retry: ReturnType<typeof setTimeout> | undefined

      const release = () => {
        if (watcherId) void BackgroundGeolocation.removeWatcher({ id: watcherId })
        watcherId = undefined
      }

      const start = (tries: number) => {
        let failed = false
        // Au lancement de l'app, le service GPS met un instant à être prêt
        const fail = (code?: string) => {
          if (stopped || failed) return
          failed = true
          if (code === 'NOT_AUTHORIZED') {
            denied = true
            release()
            onError(GPS_DENIED)
          }
          else if (tries < MAX_TRIES) retry = setTimeout(() => start(tries + 1), RETRY_MS)
          else onError('Position introuvable pour le moment')
        }
        BackgroundGeolocation.addWatcher(
          { backgroundTitle: notice.title, backgroundMessage: notice.message, requestPermissions: true, stale: false },
          (location, error) => {
            if (error) fail(error.code)
            else if (location && !stopped) cb({ lat: location.latitude, lng: location.longitude, accuracy: location.accuracy })
          },
        ).then(
          (id) => {
            watcherId = id
            if (stopped || denied) release()
          },
          (e: { code?: string } | undefined) => fail(e?.code),
        )
      }

      // Retour des réglages du téléphone : on réessaie si la position avait été refusée
      const onVisible = () => {
        if (document.hidden || !denied) return
        denied = false
        start(1)
      }

      document.addEventListener('visibilitychange', onVisible)
      start(1)
      return () => {
        stopped = true
        clearTimeout(retry)
        document.removeEventListener('visibilitychange', onVisible)
        release()
      }
    },
  }
}

/** App Android : suivi en arrière-plan. Navigateur : suivi tant que la page est ouverte. */
export function defaultPositionSource(notice: TrackingNotice): PositionSource {
  return isNativeApp() ? nativePositionSource(notice) : browserPositionSource()
}

/** Ouvre la page « Wassalli » des réglages Android (autorisations). */
export function openAppSettings(): void {
  void BackgroundGeolocation.openSettings()
}
