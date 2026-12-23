'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { removeDriverDocuments } from '@/lib/account/remove-documents'
import { profileSchema, type ProfileInput } from '@/lib/account/validation'
import { createServerSupabase } from '@/lib/supabase/server'

type Result = { error?: string }

/** Erreurs métier levées par les fonctions Postgres (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'
const FAILED = 'Action impossible pour le moment, réessayez'

async function currentUser() {
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getClaims()
  return { supabase, userId: data?.claims?.sub as string | undefined, email: data?.claims?.email as string | undefined }
}

/** Nom et téléphone de la personne connectée, quel que soit son rôle. */
export async function updateMyProfile(input: ProfileInput): Promise<Result> {
  const parsed = profileSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? FAILED }
  const { supabase, userId } = await currentUser()
  if (!userId) return { error: 'Connectez-vous' }
  const { fullName, phone } = parsed.data
  // Un livreur ou un invité doit rester joignable : on n'efface pas un numéro déjà donné
  if (!phone) {
    const { data } = await supabase.from('profiles').select('phone').eq('id', userId).maybeSingle<{ phone: string | null }>()
    if (data?.phone) return { error: 'Numéro de téléphone invalide (ex. 0555123456)' }
  }
  const { data, error } = await supabase
    .from('profiles')
    .update({ full_name: fullName, phone: phone || null })
    .eq('id', userId)
    .select('id')
  if (error || !data?.length) return { error: FAILED }
  revalidatePath('/', 'layout')
  return {}
}

/** Nouveau mot de passe, après vérification de l'ancien. */
export async function changeMyPassword(current: string, next: string): Promise<Result> {
  if (typeof next !== 'string' || next.length < 8) return { error: 'Le mot de passe doit contenir au moins 8 caractères' }
  const { supabase, userId, email } = await currentUser()
  if (!userId || !email) return { error: 'Connectez-vous' }
  const { error: wrong } = await supabase.auth.signInWithPassword({ email, password: String(current ?? '') })
  if (wrong) return { error: wrong.code === 'invalid_credentials' ? 'Mot de passe actuel incorrect' : FAILED }
  const { error } = await supabase.auth.updateUser({ password: next })
  if (error?.code === 'same_password') return { error: 'Choisissez un mot de passe différent de l’ancien' }
  if (error?.code === 'weak_password') return { error: 'Mot de passe trop faible' }
  return error ? { error: FAILED } : {}
}

/** Le livreur change de véhicule ou de plaque : ses documents sont revérifiés. */
export async function updateMyVehicle(vehicleType: string, plateNumber: string): Promise<Result> {
  const { supabase, userId } = await currentUser()
  if (!userId) return { error: 'Connectez-vous' }
  const { error } = await supabase.rpc('update_my_vehicle', { p_vehicle_type: vehicleType, p_plate_number: plateNumber })
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : FAILED }
  revalidatePath('/livreur', 'layout')
  revalidatePath('/compte')
  return {}
}

/** Supprime le compte de la personne connectée, puis la déconnecte. */
export async function deleteMyAccount(): Promise<Result> {
  const { supabase, userId } = await currentUser()
  if (!userId) return { error: 'Connectez-vous' }
  const { error } = await supabase.rpc('delete_my_account')
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : FAILED }
  await removeDriverDocuments(userId)
  await supabase.auth.signOut({ scope: 'local' })
  redirect('/')
}
