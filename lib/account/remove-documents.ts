import 'server-only'
import { DOCUMENT_TYPES, documentPath, DRIVER_DOCS_BUCKET } from '@/lib/driver/documents'
import { createAdminClient } from '@/lib/supabase/admin'

/** Efface les photos des papiers d'un compte supprimé (rien à faire s'il n'en a pas). */
export async function removeDriverDocuments(userId: string): Promise<void> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return
  const { error } = await createAdminClient().storage.from(DRIVER_DOCS_BUCKET).remove(DOCUMENT_TYPES.map((d) => documentPath(userId, d)))
  if (error) console.error('Documents du livreur non effacés', userId, error.message)
}
