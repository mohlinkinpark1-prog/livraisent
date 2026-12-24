'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createServerSupabase } from '@/lib/supabase/server'

const FAILED = 'Action impossible pour le moment, réessayez'

/** Ajoute ou retire une boutique des favoris de la personne connectée. */
export async function setFavorite(shopId: string, favorite: boolean): Promise<{ error?: string }> {
  if (!z.uuid().safeParse(shopId).success || typeof favorite !== 'boolean') return { error: FAILED }
  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return { error: 'Connectez-vous' }
  const table = supabase.from('favorite_shops')
  const { error } = favorite ? await table.insert({ shop_id: shopId }) : await table.delete().eq('shop_id', shopId)
  if (error && error.code !== '23505') return { error: FAILED } // 23505 : déjà en favori
  revalidatePath('/')
  revalidatePath(`/shops/${shopId}`)
  return {}
}
