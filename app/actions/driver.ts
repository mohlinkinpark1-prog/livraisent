'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { VEHICLE_TYPES } from '@/lib/driver/vehicles'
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
  if (error) return { error: 'Impossible de changer votre disponibilité, réessayez' }
  if (!data || data.length === 0) return { error: 'Compte livreur introuvable ou suspendu' }
  revalidatePath('/livreur')
  return {}
}
