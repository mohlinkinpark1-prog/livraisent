import { z } from 'zod'
import { createServerSupabase } from '@/lib/supabase/server'

const subscription = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
})

/** Enregistre l'abonnement push de l'appareil pour la personne connectée (RLS : soi-même). */
export async function POST(request: Request) {
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) return Response.json({ error: 'Connexion requise' }, { status: 401 })

  const parsed = subscription.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Abonnement invalide' }, { status: 400 })

  const { error } = await supabase
    .from('push_subscriptions')
    .insert({ user_id: userId, endpoint: parsed.data.endpoint, keys: parsed.data.keys })
  // 23505 : cet appareil est déjà enregistré
  if (error && error.code !== '23505') return Response.json({ error: 'Enregistrement impossible' }, { status: 500 })
  return new Response(null, { status: 204 })
}

/** Désabonne cet appareil (bouton « Couper les notifications »). */
export async function DELETE(request: Request) {
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims?.sub) return Response.json({ error: 'Connexion requise' }, { status: 401 })
  const body = z.object({ endpoint: z.string().max(1000) }).safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: 'Abonnement invalide' }, { status: 400 })
  await supabase.from('push_subscriptions').delete().eq('endpoint', body.data.endpoint)
  return new Response(null, { status: 204 })
}
