'use client'

import { useSyncExternalStore } from 'react'
import { loadCart, subscribeCart, type Cart } from '@/lib/cart'

// useSyncExternalStore exige un instantané stable : on garde la dernière
// valeur lue tant que le JSON enregistré n'a pas changé.
let lastRaw: string | null = null
let lastCart: Cart | null = null

function snapshot(): Cart | null {
  const cart = loadCart()
  const raw = cart ? JSON.stringify(cart) : null
  if (raw !== lastRaw) {
    lastRaw = raw
    lastCart = cart
  }
  return lastCart
}

/** Panier courant, mis à jour à chaque saveCart (et depuis les autres onglets). */
export function useCart(): Cart | null {
  return useSyncExternalStore(subscribeCart, snapshot, () => null)
}
