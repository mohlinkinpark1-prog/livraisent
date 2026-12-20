'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { notifyLater } from '@/lib/notifications/later'
import type { OrderEvent } from '@/lib/notifications/order-events'
import { createServerSupabase } from '@/lib/supabase/server'

type Result = { error?: string }

/** Erreurs métier levées par les fonctions Postgres (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'
const orderId = z.uuid()
const reasonSchema = z
  .string()
  .trim()
  .min(1, { error: 'Indiquez le motif du refus' })
  .max(300, { error: 'Motif trop long (300 caractères maximum)' })

async function callTransition(fn: string, params: Record<string, unknown>, event: OrderEvent): Promise<Result> {
  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return { error: 'Connectez-vous' }

  const { error } = await supabase.rpc(fn, params)
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Action impossible pour le moment, réessayez' }
  revalidatePath('/boutique', 'layout')
  revalidatePath(`/orders/${params.p_order_id}`)
  notifyLater(event, String(params.p_order_id))
  return {}
}

/** La boutique accepte une commande en attente. */
export async function acceptOrder(id: string): Promise<Result> {
  if (!orderId.safeParse(id).success) return { error: 'Commande introuvable' }
  return callTransition('shop_accept_order', { p_order_id: id }, 'accepted')
}

/** La commande est prête : elle devient visible des livreurs en ligne. */
export async function markOrderReady(id: string): Promise<Result> {
  if (!orderId.safeParse(id).success) return { error: 'Commande introuvable' }
  return callTransition('shop_mark_ready', { p_order_id: id }, 'ready')
}

/** Refus (en attente) ou annulation (rupture), motif obligatoire montré au client. */
export async function rejectOrder(id: string, reason: string): Promise<Result> {
  if (!orderId.safeParse(id).success) return { error: 'Commande introuvable' }
  const parsed = reasonSchema.safeParse(reason)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Motif invalide' }
  return callTransition('shop_reject_order', { p_order_id: id, p_reason: parsed.data }, 'rejected')
}
