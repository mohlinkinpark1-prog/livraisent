'use server'

import { after } from 'next/server'
import { z } from 'zod'
import { previewOf, type OrderMessage } from '@/lib/queries/messages'
import { sendPushToUser } from '@/lib/notifications/send'
import { createServerSupabase } from '@/lib/supabase/server'

/** Erreurs métier levées par send_order_message (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'

const schema = z.object({
  orderId: z.uuid(),
  body: z.string().trim().min(1, { error: 'Écrivez un message' }).max(500, { error: 'Message trop long (500 caractères maximum)' }),
})

/** Envoie un message au client ou au livreur de la course, puis le prévient. */
export async function sendMessage(orderId: string, body: string): Promise<{ message: OrderMessage } | { error: string }> {
  const parsed = schema.safeParse({ orderId, body })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Message invalide' }

  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims?.sub as string | undefined
  if (!userId) return { error: 'Connectez-vous' }

  const { data, error } = await supabase.rpc('send_order_message', { p_order_id: parsed.data.orderId, p_body: parsed.data.body })
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Message non envoyé, réessayez' }
  const message = data as OrderMessage

  const { data: order } = await supabase
    .from('orders')
    .select('customer_id, driver_id')
    .eq('id', parsed.data.orderId)
    .maybeSingle<{ customer_id: string; driver_id: string | null }>()
  if (order?.driver_id) {
    const toDriver = userId === order.customer_id
    const to = toDriver ? order.driver_id : order.customer_id
    const text = previewOf(message.body)
    try {
      after(() =>
        sendPushToUser(to, {
          title: toDriver ? 'Message du client' : 'Message du livreur',
          body: text,
          url: toDriver ? `/livreur/course/${orderId}` : `/orders/${orderId}`,
        }),
      )
    } catch {
      // hors requête : pas de notification
    }
  }
  return { message }
}
