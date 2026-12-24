'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createServerSupabase } from '@/lib/supabase/server'

const idsSchema = z.array(z.uuid()).min(1).max(1000)

/** La boutique (ou l'admin) confirme avoir reçu du livreur l'argent de ces commandes. */
export async function confirmShopPayment(orderIds: string[]): Promise<{ error?: string }> {
  const ids = idsSchema.safeParse(orderIds)
  if (!ids.success) return { error: 'Commande introuvable' }
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims?.sub) return { error: 'Connectez-vous' }
  const { error } = await supabase.rpc('confirm_shop_payment', { p_order_ids: ids.data })
  if (error) return { error: error.code === 'P0001' ? error.message : 'Action impossible pour le moment, réessayez' }
  revalidatePath('/boutique', 'layout')
  revalidatePath('/livreur', 'layout')
  revalidatePath('/admin')
  return {}
}
