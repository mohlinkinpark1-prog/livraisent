import { notifyOrderEvent } from '@/lib/notifications/order-events'
import { recurringMessage, type RecurringNotice } from '@/lib/notifications/recurring'
import { sendPushToUsers } from '@/lib/notifications/send'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Appelée par la base (0057) quand une commande répétée est partie, ou n'a pas pu
 * partir. Sans secret, comme order-timeouts : la base ne donne chaque annonce qu'une fois.
 */
export async function POST() {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return Response.json({ sent: 0 })
  const { data, error } = await createAdminClient().rpc('claim_recurring_notices')
  if (error) return Response.json({ error: 'Annonces indisponibles' }, { status: 500 })
  const notices = (data ?? []) as RecurringNotice[]
  await Promise.all(
    notices.flatMap((n) => [
      sendPushToUsers([n.customer_id], recurringMessage(n)),
      ...(n.order_id ? [notifyOrderEvent('created', n.order_id)] : []),
    ]),
  )
  return Response.json({ sent: notices.length })
}
