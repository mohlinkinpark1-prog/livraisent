'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { notifyLater } from '@/lib/notifications/later'
import { createServerSupabase } from '@/lib/supabase/server'

/** Erreurs métier levées par les fonctions Postgres (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'

/** Le client annule sa commande (pas encore acceptée) ou sa livraison libre (pas encore prise). */
export async function cancelOrder(orderId: string, kind: 'shop' | 'errand'): Promise<{ error?: string }> {
  if (!z.uuid().safeParse(orderId).success) return { error: 'Commande introuvable' }
  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return { error: 'Connectez-vous' }
  const { error } = await supabase.rpc(kind === 'errand' ? 'customer_cancel_errand' : 'customer_cancel_order', { p_order_id: orderId })
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Annulation impossible pour le moment, réessayez' }
  revalidatePath(`/orders/${orderId}`)
  revalidatePath(kind === 'errand' ? '/livreur/offers' : '/boutique/orders')
  if (kind === 'shop') notifyLater('client_cancelled', orderId)
  return {}
}
