import 'server-only'
import { DOCUMENT_TYPES, documentPath, DRIVER_DOCS_BUCKET } from '@/lib/driver/documents'
import { DOOR_PHOTOS_BUCKET } from '@/lib/photos'
import { createAdminClient } from '@/lib/supabase/admin'

/** Efface les photos d'un compte supprimé : papiers du livreur, portes du client (rien à faire s'il n'en a pas). */
export async function removeAccountPhotos(userId: string): Promise<void> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return
  const { error } = await createAdminClient().storage.from(DRIVER_DOCS_BUCKET).remove(DOCUMENT_TYPES.map((d) => documentPath(userId, d)))
  if (error) console.error('Documents du livreur non effacés', userId, error.message)
  const doors = createAdminClient().storage.from(DOOR_PHOTOS_BUCKET)
  const { data: photos } = await doors.list(userId, { limit: 100 })
  if (!photos?.length) return
  const { error: doorError } = await doors.remove(photos.map((p) => `${userId}/${p.name}`))
  if (doorError) console.error('Photos de porte non effacées', userId, doorError.message)
}
