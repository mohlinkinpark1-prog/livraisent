import { compressPhoto } from '@/lib/driver/documents'
import { createBrowserClient } from '@/lib/supabase/client'

/** Réduit la photo puis l'envoie. Renvoie le message d'erreur à afficher, sinon null. */
export async function uploadPhoto(bucket: string, path: string, file: File, replace = false): Promise<string | null> {
  try {
    const photo = await compressPhoto(file)
    const { error } = await createBrowserClient().storage.from(bucket).upload(path, photo, { contentType: 'image/jpeg', upsert: replace })
    return error ? 'La photo n’a pas pu être envoyée, réessayez' : null
  } catch {
    return 'Photo illisible, reprenez-la'
  }
}
