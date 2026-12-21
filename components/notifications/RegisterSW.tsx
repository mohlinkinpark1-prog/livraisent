'use client'

import { useEffect } from 'react'
import { isNativeApp } from '@/lib/native/app'

/** Enregistre le service worker (notifications push) une fois l'app chargée. */
export function RegisterSW() {
  useEffect(() => {
    // App Android : pas de Web Push dans une WebView, le service worker n'y sert à rien
    if (isNativeApp() || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // navigation privée ou HTTP : pas de notifications, l'app marche quand même
    })
  }, [])
  return null
}
