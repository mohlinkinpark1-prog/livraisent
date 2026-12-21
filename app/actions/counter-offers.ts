'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { notifyLater } from '@/lib/notifications/later'
import { createServerSupabase } from '@/lib/supabase/server'

type Result = { ok: true } | { ok: false; error: string }

/** Erreurs métier levées par les fonctions Postgres (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'
const offerId = z.uuid()

async function run(fn: 'customer_accept_counter_offer' | 'customer_decline_counter_offer', id: string): Promise<{ error: string } | { ok: true }> {
  if (!offerId.safeParse(id).success) return { error: 'Offre introuvable' }
  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return { error: 'Connectez-vous' }
  const { error } = await supabase.rpc(fn, { p_offer_id: id })
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Action impossible pour le moment, réessayez' }
  return { ok: true }
}

/** Le client accepte la contre-offre : la course part avec ce livreur, au nouveau prix. */
export async function acceptCounterOffer(id: string, orderId: string): Promise<Result> {
  const r = await run('customer_accept_counter_offer', id)
  if ('error' in r) return { ok: false, error: r.error }
  revalidatePath(`/orders/${orderId}`)
  notifyLater('assigned', orderId)
  notifyLater('counter_accepted', orderId)
  return { ok: true }
}

/** Le client refuse la contre-offre ; la commande reste ouverte aux autres livreurs. */
export async function declineCounterOffer(id: string, orderId: string): Promise<Result> {
  const r = await run('customer_decline_counter_offer', id)
  if ('error' in r) return { ok: false, error: r.error }
  revalidatePath(`/orders/${orderId}`)
  return { ok: true }
}
