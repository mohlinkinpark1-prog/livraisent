'use client'

import { Capacitor } from '@capacitor/core'
import { useSyncExternalStore } from 'react'

/** Vrai dans l'application Android Wassalli (mobile/), faux dans un navigateur. */
export function isNativeApp(): boolean {
  return typeof window !== 'undefined' && Capacitor.isNativePlatform()
}

const noSubscribe = () => () => {}

/** Même chose pour l'affichage : faux au rendu serveur, sans décalage à l'hydratation. */
export function useNativeApp(): boolean {
  return useSyncExternalStore(noSubscribe, isNativeApp, () => false)
}
