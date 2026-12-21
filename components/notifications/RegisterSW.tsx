'use client'

import { useEffect } from 'react'

/** Enregistre le service worker (notifications push) une fois l'app chargée. */
export function RegisterSW() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // navigation privée ou HTTP : pas de notifications, l'app marche quand même
    })
  }, [])
  return null
}
