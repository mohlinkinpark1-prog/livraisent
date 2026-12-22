'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { VEHICLE_TYPES } from '@/lib/driver/vehicles'
import { notifyLater } from '@/lib/notifications/later'
import { createServerSupabase } from '@/lib/supabase/server'

type Result = { error?: string }

/** Erreurs métier levées par les fonctions Postgres (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'
const vehicleSchema = z.enum(VEHICLE_TYPES, { error: 'Choisissez votre véhicule' })

async function currentUser() {
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getClaims()
  return { supabase, userId: data?.claims?.sub as string | undefined }
}

/** Un client devient livreur (rôle livreur, hors ligne au départ). */
export async function registerDriver(input: { vehicleType: string }): Promise<Result> {
  const parsed = vehicleSchema.safeParse(input?.vehicleType)
  if (!parsed.success) return { error: 'Choisissez votre véhicule' }

  const { supabase, userId } = await currentUser()
  if (!userId) return { error: 'Connectez-vous' }

  const { error } = await supabase.rpc('register_driver', { p_vehicle_type: parsed.data })
  if (error) {
    if (error.code === BUSINESS_ERROR) return { error: error.message }
    if (error.code === '23505') return { error: 'Vous êtes déjà inscrit comme livreur' }
    return { error: 'Inscription impossible pour le moment, réessayez' }
  }
  revalidatePath('/', 'layout')
  return {}
}

const courseId = z.uuid()

/**
 * Accepte une course prête. Un seul livreur peut gagner : la base refuse les
 * suivants avec « Course déjà prise ».
 */
export async function acceptCourse(orderId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!courseId.safeParse(orderId).success) return { ok: false, error: 'Course introuvable' }
  const { supabase, userId } = await currentUser()
  if (!userId) return { ok: false, error: 'Connectez-vous' }

  const { error } = await supabase.rpc('driver_accept_order', { p_order_id: orderId })
  if (error) {
    return { ok: false, error: error.code === BUSINESS_ERROR ? error.message : 'Action impossible pour le moment, réessayez' }
  }
  revalidatePath('/livreur', 'layout')
  revalidatePath(`/orders/${orderId}`)
  revalidatePath('/boutique/orders')
  notifyLater('assigned', orderId)
  return { ok: true }
}

/** Le livreur a récupéré la commande à la boutique. */
export async function markPickedUp(orderId: string): Promise<Result> {
  if (!courseId.safeParse(orderId).success) return { error: 'Course introuvable' }
  const { supabase, userId } = await currentUser()
  if (!userId) return { error: 'Connectez-vous' }
  const { error } = await supabase.rpc('mark_picked_up', { p_order_id: orderId })
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Action impossible pour le moment, réessayez' }
  revalidatePath(`/livreur/course/${orderId}`)
  revalidatePath(`/orders/${orderId}`)
  revalidatePath('/boutique/orders')
  notifyLater('picked_up', orderId)
  return {}
}

/** Livraison libre avec achats : le livreur saisit le montant du ticket (photo déjà déposée). */
export async function recordPurchase(orderId: string, amountDzd: number): Promise<Result> {
  if (!courseId.safeParse(orderId).success) return { error: 'Course introuvable' }
  if (!Number.isInteger(amountDzd) || amountDzd < 1) return { error: 'Montant des achats invalide' }
  const { supabase, userId } = await currentUser()
  if (!userId) return { error: 'Connectez-vous' }
  const { error } = await supabase.rpc('record_errand_purchase', { p_order_id: orderId, p_amount_dzd: amountDzd })
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Action impossible pour le moment, réessayez' }
  revalidatePath(`/livreur/course/${orderId}`)
  revalidatePath(`/orders/${orderId}`)
  return {}
}

/** Avant la récupération : le livreur rend la course, un autre peut la prendre. */
export async function releaseCourse(orderId: string): Promise<Result> {
  if (!courseId.safeParse(orderId).success) return { error: 'Course introuvable' }
  const { supabase, userId } = await currentUser()
  if (!userId) return { error: 'Connectez-vous' }
  const { error } = await supabase.rpc('driver_release_order', { p_order_id: orderId })
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Action impossible pour le moment, réessayez' }
  revalidatePath('/livreur', 'layout')
  revalidatePath(`/orders/${orderId}`)
  revalidatePath('/boutique/orders')
  notifyLater('released', orderId)
  notifyLater('ready', orderId)
  // Cette page de course n'est plus la sienne : on ne la recharge pas, on change d'écran
  redirect('/livreur/offers')
}

/** Après la récupération : la livraison ne peut pas se faire, avec le motif vu par le client. */
export async function failCourse(orderId: string, reason: string): Promise<Result> {
  if (!courseId.safeParse(orderId).success) return { error: 'Course introuvable' }
  const text = typeof reason === 'string' ? reason.trim() : ''
  if (!text) return { error: 'Indiquez ce qui s\'est passé' }
  if (text.length > 300) return { error: 'Motif trop long (300 caractères maximum)' }
  const { supabase, userId } = await currentUser()
  if (!userId) return { error: 'Connectez-vous' }
  const { error } = await supabase.rpc('driver_fail_order', { p_order_id: orderId, p_reason: text })
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Action impossible pour le moment, réessayez' }
  revalidatePath('/livreur', 'layout')
  revalidatePath(`/orders/${orderId}`)
  revalidatePath('/boutique/orders')
  notifyLater('failed', orderId)
  return {}
}

export type DeliveryResult = { ok: true } | { ok: false; error: string; remaining?: number }

const deliverySchema = z.object({
  code: z.string().trim().regex(/^\d{4}$/, { error: 'Le code fait 4 chiffres' }),
  cashReceivedDzd: z
    .number({ error: 'Indiquez le montant reçu' })
    .int({ error: 'Montant en dinars entiers' })
    .min(0, { error: 'Montant reçu invalide' })
    .max(10_000_000, { error: 'Montant reçu invalide' }),
})

/**
 * Livraison : le client donne son code à 4 chiffres. Après 5 mauvais codes,
 * le code est bloqué (déblocage par l'admin).
 */
export async function confirmDelivery(orderId: string, code: string, cashReceivedDzd: number): Promise<DeliveryResult> {
  if (!courseId.safeParse(orderId).success) return { ok: false, error: 'Course introuvable' }
  const parsed = deliverySchema.safeParse({ code, cashReceivedDzd })
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Saisie invalide' }

  const { supabase, userId } = await currentUser()
  if (!userId) return { ok: false, error: 'Connectez-vous' }
  const { data, error } = await supabase.rpc('confirm_delivery', {
    p_order_id: orderId,
    p_code: parsed.data.code,
    p_cash_received_dzd: parsed.data.cashReceivedDzd,
  })
  if (error) return { ok: false, error: error.code === BUSINESS_ERROR ? error.message : 'Action impossible pour le moment, réessayez' }

  const result = data as { ok: boolean; error?: string; remaining?: number }
  if (!result?.ok) return { ok: false, error: result?.error ?? 'Code incorrect', remaining: result?.remaining }
  revalidatePath('/livreur', 'layout')
  revalidatePath(`/orders/${orderId}`)
  revalidatePath('/boutique/orders')
  notifyLater('delivered', orderId)
  return { ok: true }
}

/** Passe en ligne (reçoit les courses) ou hors ligne. */
export async function setOnline(online: boolean): Promise<Result> {
  if (typeof online !== 'boolean') return { error: 'Valeur invalide' }
  const { supabase, userId } = await currentUser()
  if (!userId) return { error: 'Connectez-vous' }

  // RLS : seulement sa propre ligne, et seulement si le compte livreur est actif
  const { data, error } = await supabase
    .from('driver_profiles')
    .update(online ? { is_online: true, last_seen_at: new Date().toISOString() } : { is_online: false })
    .eq('id', userId)
    .select('id')
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Impossible de changer votre disponibilité, réessayez' }
  if (!data || data.length === 0) return { error: 'Compte livreur introuvable ou suspendu' }
  revalidatePath('/livreur')
  return {}
}

const feeSchema = z.int({ error: 'Prix invalide' }).min(1, { error: 'Prix invalide' }).max(100_000, { error: 'Prix invalide' })

/** Le livreur propose un autre prix de livraison pour une course prête. */
export async function counterOffer(orderId: string, feeDzd: number): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!courseId.safeParse(orderId).success) return { ok: false, error: 'Course introuvable' }
  const fee = feeSchema.safeParse(feeDzd)
  if (!fee.success) return { ok: false, error: 'Indiquez un prix en dinars' }
  const { supabase, userId } = await currentUser()
  if (!userId) return { ok: false, error: 'Connectez-vous' }

  const { error } = await supabase.rpc('driver_counter_offer', { p_order_id: orderId, p_fee_dzd: fee.data })
  if (error) {
    return { ok: false, error: error.code === BUSINESS_ERROR ? error.message : 'Action impossible pour le moment, réessayez' }
  }
  revalidatePath('/livreur/offers')
  notifyLater('counter_offer', orderId)
  return { ok: true }
}

/** Envoie les documents déposés (et la plaque) pour validation par l'admin. */
export async function submitDriverDocuments(plateNumber: string): Promise<Result> {
  if (typeof plateNumber !== 'string' || plateNumber.length > 40) return { error: 'Numéro d’immatriculation invalide' }
  const { supabase, userId } = await currentUser()
  if (!userId) return { error: 'Connectez-vous' }
  const { error } = await supabase.rpc('submit_driver_documents', { p_plate_number: plateNumber.trim() || null })
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Envoi impossible pour le moment, réessayez' }
  revalidatePath('/livreur')
  revalidatePath('/admin')
  return {}
}
