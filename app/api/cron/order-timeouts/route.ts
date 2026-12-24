import { notifyOrderEvent } from '@/lib/notifications/order-events'
import { createAdminClient } from '@/lib/supabase/admin'

type TimeoutEvent = { order_id: string; kind: 'ready' | 'reminder' | 'expired' | 'no_answer' }

/**
 * Appelée chaque minute par la tâche planifiée de la base (pg_cron) quand une
 * course n'a pas été prise : relance des livreurs à 10 min, annulation à 30 min,
 * et à l'ouverture d'une course programmée (livreurs prévenus). Aussi quand une
 * boutique laisse une commande 30 min sans réponse : elle est annulée.
 * Sans secret : chaque événement n'est récupéré qu'une fois par la base, donc
 * un appel en trop n'envoie rien de plus.
 */
export async function POST() {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return Response.json({ sent: 0 })
  const admin = createAdminClient()
  const { data, error } = await admin.rpc('claim_order_timeout_events')
  if (error) return Response.json({ error: 'Événements indisponibles' }, { status: 500 })
  const events = (data ?? []) as TimeoutEvent[]
  await Promise.all(events.map((e) => notifyOrderEvent(e.kind, e.order_id)))
  return Response.json({ sent: events.length })
}
