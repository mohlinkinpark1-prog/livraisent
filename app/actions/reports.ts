'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { REPORT_CATEGORIES } from '@/lib/reports/categories'
import { createServerSupabase } from '@/lib/supabase/server'

/** Erreurs métier levées par les fonctions Postgres (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'

const schema = z.object({
  category: z.enum(REPORT_CATEGORIES, { error: 'Choisissez le type de problème' }),
  message: z.string().trim().min(1, { error: 'Décrivez le problème' }).max(1000, { error: 'Description trop longue (1000 caractères maximum)' }),
  orderId: z.uuid().nullable(),
})

/** Signale un problème à l'équipe Wassalli, lié ou non à une commande. */
export async function createReport(input: { category: string; message: string; orderId: string | null }): Promise<{ error?: string }> {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Signalement invalide' }
  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return { error: 'Connectez-vous' }
  const { error } = await supabase.rpc('create_report', {
    p_category: parsed.data.category,
    p_message: parsed.data.message,
    p_order_id: parsed.data.orderId,
  })
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Signalement non envoyé, réessayez' }
  revalidatePath('/admin')
  return {}
}

/** L'admin marque un signalement comme traité, avec une note facultative. */
export async function resolveReport(reportId: string, note: string): Promise<{ error?: string }> {
  if (!z.uuid().safeParse(reportId).success) return { error: 'Signalement introuvable' }
  if (note.length > 1000) return { error: 'Note trop longue (1000 caractères maximum)' }
  const supabase = await createServerSupabase()
  const { error } = await supabase.rpc('admin_resolve_report', { p_report_id: reportId, p_note: note })
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Action impossible pour le moment, réessayez' }
  revalidatePath('/admin')
  return {}
}
