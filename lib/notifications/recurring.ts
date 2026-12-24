import type { PushPayload } from '@/lib/notifications/send'

export type RecurringNotice = { customer_id: string; order_id: string | null; error: string | null; paused: boolean }

/** Ce que le client lit quand sa commande répétée part, ou ne part pas. */
export function recurringMessage(n: RecurringNotice): PushPayload {
  if (n.order_id) return { title: 'Votre commande répétée est partie', body: 'La boutique doit maintenant l’accepter', url: `/orders/${n.order_id}` }
  return {
    title: n.paused ? 'Commande répétée arrêtée' : 'Votre commande répétée n’est pas partie',
    body: n.error ?? 'Ouvrez Wassalli pour la reprendre',
    url: '/orders',
  }
}
