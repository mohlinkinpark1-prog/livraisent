'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createServerSupabase } from '@/lib/supabase/server'

/** Lien envoyé à la mauvaise personne : l'ancien s'arrête, un nouveau le remplace. */
export async function renewTrackingLink(orderId: string): Promise<{ error?: string }> {
  if (!z.uuid().safeParse(orderId).success) return { error: 'Commande introuvable' }
  const supabase = await createServerSupabase()
  const { error } = await supabase.rpc('renew_tracking_link', { p_order_id: orderId })
  if (error) return { error: error.code === 'P0001' ? error.message : 'Action impossible pour le moment, réessayez' }
  revalidatePath(`/orders/${orderId}`)
  return {}
}
