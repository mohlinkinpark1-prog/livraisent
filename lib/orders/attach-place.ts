import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { isEmptyPlace, type Place } from '@/lib/orders/place'
import { DOOR_PHOTOS_BUCKET, PHOTO_URL_SECONDS } from '@/lib/photos'

export const placeSchema = z.object({
  landmark: z.string().trim().max(200, { error: 'Repère trop long (200 caractères maximum)' }),
  photoPath: z.string().max(120).nullable(),
})

/**
 * Joint le repère et la photo à une commande qui vient d'être créée. Un échec
 * n'annule pas la commande : le client peut encore les ajouter depuis sa page.
 */
export async function attachPlace(supabase: SupabaseClient, orderId: string, place: Place | undefined): Promise<void> {
  if (!place || isEmptyPlace(place)) return
  const { error } = await supabase.rpc('set_order_place', { p_order_id: orderId, p_landmark: place.landmark.trim() || null, p_photo_path: place.photoPath })
  if (error) console.error('Repère non joint à la commande', orderId, error.message)
}

/** Repère d'une commande et lien temporaire vers la photo ; null si rien, ou pas le droit (RLS). */
export async function getOrderPlace(supabase: SupabaseClient, orderId: string): Promise<(Place & { photoUrl: string | null }) | null> {
  const { data } = await supabase
    .from('order_places')
    .select('landmark, photo_path')
    .eq('order_id', orderId)
    .maybeSingle<{ landmark: string | null; photo_path: string | null }>()
  if (!data) return null
  const signed = data.photo_path ? await supabase.storage.from(DOOR_PHOTOS_BUCKET).createSignedUrl(data.photo_path, PHOTO_URL_SECONDS) : null
  return { landmark: data.landmark ?? '', photoPath: data.photo_path, photoUrl: signed?.data?.signedUrl ?? null }
}
