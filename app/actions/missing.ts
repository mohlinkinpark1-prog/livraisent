'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { notifyLater } from '@/lib/notifications/later'
import type { OrderEvent } from '@/lib/notifications/order-events'
import { createServerSupabase } from '@/lib/supabase/server'

type Result = { error?: string }

async function call(fn: string, orderId: string, params: Record<string, unknown>, event: OrderEvent): Promise<Result> {
  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return { error: 'Connectez-vous' }
  const { error } = await supabase.rpc(fn, { p_order_id: orderId, ...params })
  if (error) return { error: error.code === 'P0001' ? error.message : 'Action impossible pour le moment, réessayez' }
  revalidatePath('/boutique', 'layout')
  revalidatePath(`/orders/${orderId}`)
  notifyLater(event, orderId)
  return {}
}

/** La boutique n'a plus ces produits : le client doit répondre avant la suite. */
export async function reportMissing(orderId: string, itemIds: string[]): Promise<Result> {
  if (!z.uuid().safeParse(orderId).success) return { error: 'Commande introuvable' }
  if (!z.array(z.uuid()).min(1).max(50).safeParse(itemIds).success) return { error: 'Choisissez au moins un produit' }
  return call('shop_report_missing', orderId, { p_item_ids: itemIds }, 'missing_asked')
}

/** Réponse du client : recevoir le reste, ou annuler. */
export async function answerMissing(orderId: string, go: boolean): Promise<Result> {
  if (!z.uuid().safeParse(orderId).success || typeof go !== 'boolean') return { error: 'Commande introuvable' }
  return call('customer_answer_missing', orderId, { p_continue: go }, go ? 'missing_accepted' : 'client_cancelled')
}
