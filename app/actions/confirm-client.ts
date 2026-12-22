'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { notifyLater } from '@/lib/notifications/later'
import { createServerSupabase } from '@/lib/supabase/server'

/** Erreurs métier levées par les fonctions Postgres (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'

/**
 * Un client sans compte a répondu sur WhatsApp : l'admin ou le livreur de la
 * course le confirme (la base vérifie qui appelle). Débloque toutes ses commandes.
 */
export async function confirmClient(orderId: string): Promise<{ error?: string }> {
  if (!z.uuid().safeParse(orderId).success) return { error: 'Commande introuvable' }
  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return { error: 'Connectez-vous' }
  const { data, error } = await supabase.rpc('confirm_client', { p_order_id: orderId })
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Action impossible pour le moment, réessayez' }
  revalidatePath('/admin')
  revalidatePath('/livreur', 'layout')
  revalidatePath('/boutique/orders')
  for (const id of (data ?? []) as string[]) {
    revalidatePath(`/orders/${id}`)
    notifyLater('client_confirmed', id)
  }
  return {}
}
