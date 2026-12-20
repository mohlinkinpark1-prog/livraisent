import { z } from 'zod'
import { fetchOrsRoute } from '@/lib/geo/ors'
import { createServerSupabase } from '@/lib/supabase/server'

const point = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
const body = z.object({ from: point, to: point, profile: z.enum(['driving-car', 'cycling-regular']).default('driving-car') })

/** Itinéraire pour la carte du livreur ou du client. Connexion requise : la clé ORS a un quota. */
export async function POST(request: Request) {
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims?.sub) return Response.json({ error: 'Connexion requise' }, { status: 401 })

  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Coordonnées invalides' }, { status: 400 })

  const route = await fetchOrsRoute(parsed.data.profile, parsed.data.from, parsed.data.to)
  if (!route) return Response.json({ error: 'Itinéraire indisponible' }, { status: 502 })
  return Response.json(route)
}
