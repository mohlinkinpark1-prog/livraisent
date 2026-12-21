'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { notifyLater } from '@/lib/notifications/later'
import { createServerSupabase } from '@/lib/supabase/server'

type Result = { error?: string }

/** Erreurs métier levées par les fonctions Postgres (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'
const id = z.uuid()

/** Vérifie le rôle admin avant tout appel de fonction (la base revérifie). */
async function adminClient() {
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) return { error: 'Connectez-vous' as const }
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', userId)
    .maybeSingle<{ role: string; is_active: boolean }>()
  if (!profile || profile.role !== 'admin' || !profile.is_active) return { error: 'Réservé aux administrateurs' as const }
  return { supabase }
}

function dbError(error: { code?: string; message: string }): Result {
  return { error: error.code === BUSINESS_ERROR ? error.message : 'Action impossible pour le moment, réessayez' }
}

/** Active ou désactive un compte (et sa boutique ou son profil livreur). */
export async function setAccountActive(profileId: string, active: boolean): Promise<Result> {
  if (!id.safeParse(profileId).success || typeof active !== 'boolean') return { error: 'Compte introuvable' }
  const c = await adminClient()
  if ('error' in c) return { error: c.error }
  const { error } = await c.supabase.rpc('admin_set_account_active', { p_profile_id: profileId, p_active: active })
  if (error) return dbError(error)
  revalidatePath('/admin')
  return {}
}

/** Annule une commande en cours avec un motif (visible par le client). */
export async function adminCancelOrder(orderId: string, reason: string): Promise<Result> {
  if (!id.safeParse(orderId).success) return { error: 'Commande introuvable' }
  const motif = (reason ?? '').trim()
  if (!motif) return { error: 'Indiquez le motif de l’annulation' }
  if (motif.length > 300) return { error: 'Motif trop long (300 caractères maximum)' }
  const c = await adminClient()
  if ('error' in c) return { error: c.error }
  const { error } = await c.supabase.rpc('admin_cancel_order', { p_order_id: orderId, p_reason: motif })
  if (error) return dbError(error)
  revalidatePath('/admin')
  notifyLater('admin_cancelled', orderId)
  return {}
}

/** Débloque le code de livraison (bloqué après trop d'essais ratés). */
export async function adminUnlockDeliveryCode(orderId: string): Promise<Result> {
  if (!id.safeParse(orderId).success) return { error: 'Commande introuvable' }
  const c = await adminClient()
  if ('error' in c) return { error: c.error }
  const { error } = await c.supabase.rpc('admin_unlock_delivery_code', { p_order_id: orderId })
  if (error) return dbError(error)
  revalidatePath('/admin')
  return {}
}

const pricingSchema = z
  .object({
    suggestedDzd: z.int({ error: 'Prix invalide' }).min(1, { error: 'Prix invalide' }),
    minDzd: z.int({ error: 'Prix invalide' }).min(1, { error: 'Prix invalide' }),
    maxDzd: z.int({ error: 'Prix invalide' }).max(100_000, { error: 'Prix invalide' }),
    commissionPct: z.number({ error: 'Commission invalide' }).min(0, { error: 'Commission entre 0 et 50 %' }).max(50, { error: 'Commission entre 0 et 50 %' }),
  })
  .refine((p) => p.minDzd <= p.suggestedDzd && p.suggestedDzd <= p.maxDzd, {
    error: 'Il faut minimum ≤ conseillé ≤ maximum',
  })

/** Prix de livraison conseillé, fourchette autorisée et commission plateforme. */
export async function updatePricing(input: { suggestedDzd: number; minDzd: number; maxDzd: number; commissionPct: number }): Promise<Result> {
  const parsed = pricingSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Réglages invalides' }
  const c = await adminClient()
  if ('error' in c) return { error: c.error }
  const p = parsed.data
  const { error } = await c.supabase.rpc('admin_update_pricing', {
    p_suggested_fee_dzd: p.suggestedDzd,
    p_min_fee_dzd: p.minDzd,
    p_max_fee_dzd: p.maxDzd,
    p_commission_pct: p.commissionPct,
  })
  if (error) return dbError(error)
  revalidatePath('/admin')
  revalidatePath('/checkout')
  return {}
}
