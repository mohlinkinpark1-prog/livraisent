'use server'

import { z } from 'zod'
import { distanceKm } from '@/lib/geo/distance'
import { fetchOrsRoute } from '@/lib/geo/ors'
import { createServerSupabase } from '@/lib/supabase/server'

const point = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
const schema = z.object({ from: z.array(z.union([z.uuid(), point])).min(1).max(3), to: point })

/** Par la route, un trajet en ville est environ 30 % plus long qu'en ligne droite. */
const ROAD_FACTOR = 1.3

export type DeliveryOrigin = string | { lat: number; lng: number }

/** Boutiques qui ne livrent pas jusque-là. Même calcul que create_order (0043), qui décide. */
export async function shopsOutOfZone(shopIds: string[], to: { lat: number; lng: number }): Promise<string[]> {
  const parsed = schema.safeParse({ from: shopIds, to })
  if (!parsed.success) return []
  const supabase = await createServerSupabase()
  const { data } = await supabase.from('shops').select('id, lat, lng, max_distance_km').in('id', shopIds).not('max_distance_km', 'is', null)
  return ((data ?? []) as Array<{ id: string; lat: number; lng: number; max_distance_km: number }>)
    .filter((s) => distanceKm(s, parsed.data.to) * ROAD_FACTOR > s.max_distance_km)
    .map((s) => s.id)
}

/**
 * Km par la route entre chaque départ (boutique ou point) et l'adresse de
 * livraison. Sans itinéraire, estimation à partir de la ligne droite ; null si le
 * départ est inconnu.
 */
export async function deliveryDistances(from: DeliveryOrigin[], to: { lat: number; lng: number }): Promise<Array<number | null>> {
  const parsed = schema.safeParse({ from, to })
  if (!parsed.success) return []
  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()

  const shopIds = parsed.data.from.filter((o) => typeof o === 'string')
  const shops = new Map<string, { lat: number; lng: number }>()
  if (shopIds.length > 0) {
    const { data } = await supabase.from('shops').select('id, lat, lng').in('id', shopIds)
    for (const s of (data ?? []) as Array<{ id: string; lat: number; lng: number }>) shops.set(s.id, { lat: s.lat, lng: s.lng })
  }
  return Promise.all(
    parsed.data.from.map(async (o) => {
      const start = typeof o === 'string' ? shops.get(o) : o
      if (!start) return null
      // Le service d'itinéraire a un quota : réservé aux personnes connectées
      const route = auth?.claims?.sub ? await fetchOrsRoute('driving-car', start, parsed.data.to) : null
      return route && route.distanceMeters > 0 ? route.distanceMeters / 1000 : distanceKm(start, parsed.data.to) * ROAD_FACTOR
    }),
  )
}
