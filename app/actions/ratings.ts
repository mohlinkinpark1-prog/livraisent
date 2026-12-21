'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getUserCards, type UserCard } from '@/lib/queries/user-cards'
import { createServerSupabase } from '@/lib/supabase/server'

type Result = { ok: true } | { ok: false; error: string }

/** Erreurs métier levées par les fonctions Postgres (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'

const ratingSchema = z.object({
  orderId: z.uuid({ error: 'Commande introuvable' }),
  stars: z.int({ error: 'Choisissez une note de 1 à 5 étoiles' }).min(1, { error: 'Choisissez une note de 1 à 5 étoiles' }).max(5, { error: 'Choisissez une note de 1 à 5 étoiles' }),
  comment: z.string().trim().max(300, { error: 'Commentaire trop long (300 caractères au plus)' }).optional(),
})

/** Noter l'autre personne d'une commande livrée (le client note le livreur, et inversement). */
export async function rateOrder(orderId: string, stars: number, comment?: string): Promise<Result> {
  const parsed = ratingSchema.safeParse({ orderId, stars, comment })
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Note invalide' }
  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return { ok: false, error: 'Connectez-vous' }
  const { error } = await supabase.rpc('rate_order', {
    p_order_id: parsed.data.orderId,
    p_stars: parsed.data.stars,
    p_comment: parsed.data.comment || null,
  })
  if (error) return { ok: false, error: error.code === BUSINESS_ERROR ? error.message : 'Note impossible pour le moment, réessayez' }
  revalidatePath(`/orders/${orderId}`)
  revalidatePath(`/livreur/course/${orderId}`)
  return { ok: true }
}

const ids = z.array(z.uuid()).max(50)

/** Fiches publiques, pour une contre-offre arrivée en direct. */
export async function loadUserCards(userIds: string[]): Promise<Record<string, UserCard>> {
  if (!ids.safeParse(userIds).success) return {}
  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return {}
  return getUserCards(supabase, userIds)
}
