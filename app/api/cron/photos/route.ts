import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Appelée chaque nuit par la base (0056) : efface les photos de porte qui ne servent
 * plus et les photos de livraison de plus de 90 jours. Sans secret : la liste vient
 * de la base, un appel en trop n'efface rien de plus.
 */
export async function POST() {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return Response.json({ removed: 0 })
  const admin = createAdminClient()
  const { data, error } = await admin.rpc('photos_to_purge')
  if (error) return Response.json({ error: 'Liste indisponible' }, { status: 500 })
  const byBucket = new Map<string, string[]>()
  for (const p of (data ?? []) as Array<{ bucket: string; path: string }>) byBucket.set(p.bucket, [...(byBucket.get(p.bucket) ?? []), p.path])
  let removed = 0
  for (const [bucket, paths] of byBucket) {
    const { error: failed } = await admin.storage.from(bucket).remove(paths)
    if (failed) console.error('Photos non effacées', bucket, failed.message)
    else removed += paths.length
  }
  return Response.json({ removed })
}
