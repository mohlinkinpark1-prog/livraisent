'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { removeDriverDocuments } from '@/lib/account/remove-documents'
import { profileSchema, type ProfileInput } from '@/lib/account/validation'
import { notifyLater } from '@/lib/notifications/later'
import { notifyRechargeReviewed, type ReviewedRecharge } from '@/lib/notifications/points'
import { shopSettingsSchema, type ShopSettingsInput } from '@/lib/shop/settings'
import { createAdminClient } from '@/lib/supabase/admin'
import { createServerSupabase } from '@/lib/supabase/server'
import { REPLY_WINDOW_MS } from '@/lib/whatsapp-webhook'
import { sendText } from '@/lib/whatsapp-send'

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
  revalidatePath('/admin', 'layout')
  return {}
}

/** Marque des messages WhatsApp comme traités. */
export async function handleWhatsapp(messageIds: string[]): Promise<Result> {
  const ids = z.array(z.string().min(1).max(300)).min(1).max(200).safeParse(messageIds)
  if (!ids.success) return { error: 'Message introuvable' }
  const c = await adminClient()
  if ('error' in c) return { error: c.error }
  const { error } = await c.supabase.rpc('admin_handle_whatsapp', { p_ids: ids.data })
  if (error) return dbError(error)
  revalidatePath('/admin/messages')
  return {}
}

/** Répond à une personne depuis le numéro de Wassalli, puis range ses messages. */
export async function replyWhatsapp(messageIds: string[], reply: string): Promise<Result> {
  const ids = z.array(z.string().min(1).max(300)).min(1).max(200).safeParse(messageIds)
  if (!ids.success) return { error: 'Message introuvable' }
  const text = String(reply ?? '').trim()
  if (!text) return { error: 'Écrivez votre réponse' }
  if (text.length > 1000) return { error: 'Réponse trop longue (1000 caractères maximum)' }
  const c = await adminClient()
  if ('error' in c) return { error: c.error }
  const { data: last } = await c.supabase
    .from('whatsapp_messages')
    .select('phone, user_id, name, sent_at')
    .in('id', ids.data)
    .eq('outgoing', false)
    .order('sent_at', { ascending: false })
    .limit(1)
    .maybeSingle<{ phone: string | null; user_id: string | null; name: string | null; sent_at: string }>()
  const to = last?.phone ?? (last?.user_id ? { userId: last.user_id } : null)
  if (!last || !to) return { error: 'Message introuvable' }
  if (Date.now() - Date.parse(last.sent_at) > REPLY_WINDOW_MS) return { error: 'Plus de 24 h depuis son message : WhatsApp ne permet plus de répondre d’ici' }

  const sentId = await sendText(to, text)
  if (!sentId) return { error: 'La réponse n’est pas partie, réessayez' }
  const now = new Date().toISOString()
  const { error: unsaved } = await createAdminClient()
    .from('whatsapp_messages')
    .insert({ id: sentId, phone: last.phone, user_id: last.user_id, name: last.name, body: text, sent_at: now, handled_at: now, outgoing: true })
  const { error } = await c.supabase.rpc('admin_handle_whatsapp', { p_ids: ids.data })
  revalidatePath('/admin/messages')
  // Déjà partie : ne pas laisser croire qu'il faut la renvoyer
  return unsaved || error ? { error: 'Réponse envoyée, mais pas enregistrée ici. Ne la renvoyez pas.' } : {}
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
    includedKm: z.int({ error: 'Distance invalide' }).min(0, { error: 'Distance invalide' }).max(100, { error: 'Distance invalide' }),
    perKmDzd: z.int({ error: 'Prix par km invalide' }).min(0, { error: 'Prix par km invalide' }).max(1000, { error: 'Prix par km invalide' }),
  })
  .refine((p) => p.minDzd <= p.suggestedDzd && p.suggestedDzd <= p.maxDzd, {
    error: 'Il faut minimum ≤ conseillé ≤ maximum',
  })

/** Prix de livraison conseillé et fourchette autorisée. */
export async function updatePricing(input: z.input<typeof pricingSchema>): Promise<Result> {
  const parsed = pricingSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Réglages invalides' }
  const c = await adminClient()
  if ('error' in c) return { error: c.error }
  const p = parsed.data
  const { error } = await c.supabase.rpc('admin_update_pricing', {
    p_suggested_fee_dzd: p.suggestedDzd,
    p_min_fee_dzd: p.minDzd,
    p_max_fee_dzd: p.maxDzd,
    p_included_km: p.includedKm,
    p_per_km_dzd: p.perKmDzd,
  })
  if (error) return dbError(error)
  revalidatePath('/admin')
  revalidatePath('/checkout')
  revalidatePath('/envoyer')
  return {}
}

/** Valide les documents d'un livreur, ou les refuse avec ce qu'il doit corriger. */
export async function reviewDriver(driverId: string, approve: boolean, note: string): Promise<Result> {
  if (!id.safeParse(driverId).success || typeof approve !== 'boolean') return { error: 'Livreur introuvable' }
  const motif = (note ?? '').trim()
  if (!approve && !motif) return { error: 'Indiquez au livreur ce qu’il doit corriger' }
  if (motif.length > 300) return { error: 'Motif trop long (300 caractères maximum)' }
  const c = await adminClient()
  if ('error' in c) return { error: c.error }
  const { error } = await c.supabase.rpc('admin_review_driver', { p_driver_id: driverId, p_approve: approve, p_note: motif || null })
  if (error) return dbError(error)
  revalidatePath('/admin')
  revalidatePath('/livreur')
  return {}
}

/** Appel d'une fonction admin sur les points, puis mise à jour des écrans. */
async function pointsCall(fn: string, params: Record<string, unknown>): Promise<Result & { data?: unknown }> {
  const c = await adminClient()
  if ('error' in c) return { error: c.error }
  const { data, error } = await c.supabase.rpc(fn, params)
  if (error) return dbError(error)
  revalidatePath('/admin', 'layout')
  return { data }
}

/** Confirme une recharge (argent reçu) ou la refuse avec un motif. */
export async function reviewRecharge(requestId: string, approve: boolean, note: string): Promise<Result> {
  if (!id.safeParse(requestId).success || typeof approve !== 'boolean') return { error: 'Demande introuvable' }
  const motif = (note ?? '').trim()
  if (!approve && !motif) return { error: 'Indiquez le motif du refus' }
  if (motif.length > 300) return { error: 'Motif trop long (300 caractères maximum)' }
  const r = await pointsCall('admin_review_recharge', { p_request_id: requestId, p_approve: approve, p_note: motif || null })
  if (r.error) return { error: r.error }
  if (r.data) notifyRechargeReviewed(r.data as ReviewedRecharge)
  return {}
}

/** Recharge payée en main propre, sans demande dans l'application. */
export async function rechargePoints(userId: string, amountDzd: number, note: string): Promise<Result> {
  if (!id.safeParse(userId).success) return { error: 'Compte introuvable' }
  if (!Number.isInteger(amountDzd)) return { error: 'Choisissez une recharge de la liste' }
  const { error } = await pointsCall('admin_recharge_points', { p_user_id: userId, p_amount_dzd: amountDzd, p_note: (note ?? '').trim().slice(0, 300) || null })
  return error ? { error } : {}
}

/** Corrige un solde à la main, motif obligatoire (visible par la personne). */
export async function adjustPoints(userId: string, points: number, note: string): Promise<Result> {
  if (!id.safeParse(userId).success) return { error: 'Compte introuvable' }
  if (!Number.isInteger(points) || points === 0) return { error: 'Nombre de points invalide' }
  const motif = (note ?? '').trim()
  if (!motif) return { error: 'Indiquez le motif de la correction' }
  if (motif.length > 300) return { error: 'Motif trop long (300 caractères maximum)' }
  const { error } = await pointsCall('admin_adjust_points', { p_user_id: userId, p_points: points, p_note: motif })
  return error ? { error } : {}
}

/** Prolonge l'essai gratuit. */
export async function extendTrial(userId: string, days: number): Promise<Result> {
  if (!id.safeParse(userId).success) return { error: 'Compte introuvable' }
  if (!Number.isInteger(days) || days < 1 || days > 90) return { error: 'Entre 1 et 90 jours' }
  const { error } = await pointsCall('admin_extend_trial', { p_user_id: userId, p_days: days })
  return error ? { error } : {}
}

/** Texte « où payer » montré aux boutiques et aux livreurs (RIP BaridiMob, téléphone). */
export async function setPaymentInfo(text: string): Promise<Result> {
  const value = (text ?? '').trim()
  if (value.length > 500) return { error: 'Texte trop long (500 caractères maximum)' }
  const c = await adminClient()
  if ('error' in c) return { error: c.error }
  const { data, error } = await c.supabase.from('platform_settings').update({ value }).eq('key', 'points_payment_info').select('key')
  if (error || !data?.length) return { error: 'Action impossible pour le moment, réessayez' }
  revalidatePath('/admin/points')
  return {}
}

/** Appel d'une fonction admin sur un compte, puis mise à jour des écrans. */
async function accountCall(fn: string, accountId: string, params: Record<string, unknown>): Promise<Result> {
  if (!id.safeParse(accountId).success) return { error: 'Compte introuvable' }
  const c = await adminClient()
  if ('error' in c) return { error: c.error }
  const { error } = await c.supabase.rpc(fn, params)
  if (error) return dbError(error)
  revalidatePath('/', 'layout')
  return {}
}

/** Corrige le nom et le téléphone de n'importe quel compte. */
export async function adminUpdateAccount(accountId: string, input: ProfileInput): Promise<Result> {
  const parsed = profileSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Informations invalides' }
  return accountCall('admin_update_account', accountId, { p_id: accountId, p_full_name: parsed.data.fullName, p_phone: parsed.data.phone })
}

/** Corrige le véhicule et la plaque d'un livreur (il reste validé). */
export async function adminUpdateDriver(accountId: string, vehicleType: string, plateNumber: string): Promise<Result> {
  return accountCall('admin_update_driver', accountId, { p_id: accountId, p_vehicle_type: vehicleType, p_plate_number: plateNumber })
}

/** Corrige la boutique d'un compte. */
export async function adminUpdateShop(ownerId: string, input: ShopSettingsInput): Promise<Result> {
  const parsed = shopSettingsSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Réglages invalides' }
  const s = parsed.data
  return accountCall('admin_update_shop', ownerId, {
    p_owner_id: ownerId,
    p_name: s.name,
    p_description: s.description ?? null,
    p_phone: s.phone,
    p_category: s.category ?? 'autre',
    p_address: s.address,
    p_lat: s.lat,
    p_lng: s.lng,
  })
}

/** Supprime un compte pour toujours (refusé s'il a une commande en cours). */
export async function adminDeleteAccount(accountId: string): Promise<Result> {
  const r = await accountCall('admin_delete_account', accountId, { p_id: accountId })
  if (r.error) return r
  await removeDriverDocuments(accountId)
  redirect('/admin/comptes')
}
