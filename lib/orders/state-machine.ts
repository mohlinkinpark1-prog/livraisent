import type { OrderStatus } from '@/lib/types'

export type TransitionActor = 'client' | 'boutique' | 'livreur' | 'admin'

/**
 * Transitions autorisées, par acteur. Même règle que les fonctions Postgres
 * (shop_accept_order, shop_mark_ready, shop_reject_order, puis les RPC livreur
 * et admin) : la base reste l'autorité, ceci sert à l'affichage des boutons.
 */
const TRANSITIONS: Record<TransitionActor, Array<[OrderStatus, OrderStatus]>> = {
  client: [['pending', 'cancelled']],
  boutique: [
    ['pending', 'accepted'],
    ['pending', 'cancelled'], // refus, motif obligatoire
    ['accepted', 'ready'],
    ['accepted', 'cancelled'], // rupture, motif obligatoire
    ['ready', 'cancelled'], // tant qu'aucun livreur ne l'a prise
  ],
  livreur: [
    ['ready', 'assigned'],
    ['assigned', 'picked_up'],
    ['assigned', 'ready'], // course rendue aux autres livreurs
    ['picked_up', 'delivered'],
    ['picked_up', 'failed'],
  ],
  admin: [],
}

const TERMINAL: OrderStatus[] = ['delivered', 'failed', 'cancelled']

export function isTerminal(status: OrderStatus): boolean {
  return TERMINAL.includes(status)
}

export function canTransition(from: OrderStatus, to: OrderStatus, actor: TransitionActor): boolean {
  if (from === to) return false
  if (actor === 'admin') return to === 'cancelled' && !isTerminal(from)
  return TRANSITIONS[actor].some(([f, t]) => f === from && t === to)
}
