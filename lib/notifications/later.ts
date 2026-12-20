import 'server-only'
import { after } from 'next/server'
import { notifyOrderEvent, type OrderEvent } from '@/lib/notifications/order-events'

/** Prévient les personnes concernées après la réponse : l'action n'attend pas l'envoi. */
export function notifyLater(event: OrderEvent, orderId: string): void {
  try {
    after(() => notifyOrderEvent(event, orderId))
  } catch {
    // hors requête (tests, script) : pas de notification
  }
}
