'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { placeSchema } from '@/lib/orders/attach-place'
import type { Place } from '@/lib/orders/place'
import { createServerSupabase } from '@/lib/supabase/server'

/** Le client ajoute ou change le repère et la photo d'une commande en cours. */
export async function setOrderPlace(orderId: string, place: Place): Promise<{ error?: string }> {
  const parsed = placeSchema.safeParse(place)
  if (!z.uuid().safeParse(orderId).success) return { error: 'Commande introuvable' }
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Saisie invalide' }
  const supabase = await createServerSupabase()
  const { error } = await supabase.rpc('set_order_place', {
    p_order_id: orderId,
    p_landmark: parsed.data.landmark || null,
    p_photo_path: parsed.data.photoPath,
  })
  if (error) return { error: error.code === 'P0001' ? error.message : 'Action impossible pour le moment, réessayez' }
  revalidatePath(`/orders/${orderId}`)
  return {}
}
