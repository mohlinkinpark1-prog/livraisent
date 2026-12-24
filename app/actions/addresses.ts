'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { placeSchema } from '@/lib/orders/attach-place'
import { ADDRESS_COLUMNS, type SavedAddress } from '@/lib/queries/addresses'
import { createServerSupabase } from '@/lib/supabase/server'

const FAILED = 'Action impossible pour le moment, réessayez'
const schema = z.object({
  label: z.string().trim().min(1, { error: 'Donnez un nom à cette adresse' }).max(40, { error: 'Nom trop long (40 caractères maximum)' }),
  address: z.string().trim().min(1).max(300),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  place: placeSchema.optional(),
})

/** Enregistre une adresse ; le même nom remplace l'ancienne. */
export async function saveAddress(input: z.input<typeof schema>): Promise<{ saved: SavedAddress } | { error: string }> {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { error: ['label', 'place'].includes(String(parsed.error.issues[0]?.path[0])) ? parsed.error.issues[0].message : FAILED }
  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims?.sub
  if (!userId) return { error: 'Connectez-vous' }
  const { place, ...address } = parsed.data
  const { data, error } = await supabase
    .from('saved_addresses')
    .upsert({ user_id: userId, ...address, landmark: place?.landmark || null, photo_path: place?.photoPath ?? null }, { onConflict: 'user_id,label' })
    .select(ADDRESS_COLUMNS)
    .single<SavedAddress>()
  if (error) return { error: error.code === 'P0001' ? error.message : FAILED }
  revalidatePath('/compte')
  return { saved: data }
}

export async function deleteAddress(id: string): Promise<{ error?: string }> {
  if (!z.uuid().safeParse(id).success) return { error: FAILED }
  const supabase = await createServerSupabase()
  const { error } = await supabase.from('saved_addresses').delete().eq('id', id)
  if (error) return { error: FAILED }
  revalidatePath('/compte')
  return {}
}
