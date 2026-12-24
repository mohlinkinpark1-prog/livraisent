import type { SupabaseClient } from '@supabase/supabase-js'
import { createPublicSupabase } from '@/lib/supabase/public'

/** Frais de livraison en DA, lus dans platform_settings (seule source de vérité). */
export async function getDeliveryFeeDzd(supabase: SupabaseClient = createPublicSupabase()): Promise<number> {
  const { data, error } = await supabase
    .from('platform_settings')
    .select('value')
    .eq('key', 'delivery_fee_dzd')
    .maybeSingle<{ value: string }>()
  if (error || !data) throw new Error('Frais de livraison introuvables')
  const fee = Number(data.value)
  if (!Number.isInteger(fee) || fee < 0) throw new Error('Frais de livraison invalides')
  return fee
}

export type DeliveryFeeRange = { suggestedDzd: number; minDzd: number; maxDzd: number; purchaseMaxDzd?: number; includedKm?: number; perKmDzd?: number }

/** Prix de livraison suggéré et fourchette autorisée (le client propose, le livreur peut contre-proposer). */
export async function getDeliveryFeeRange(supabase: SupabaseClient = createPublicSupabase()): Promise<DeliveryFeeRange> {
  const { data, error } = await supabase
    .from('platform_settings')
    .select('key, value')
    .in('key', ['delivery_fee_dzd', 'delivery_fee_min_dzd', 'delivery_fee_max_dzd', 'delivery_fee_included_km', 'delivery_fee_per_km_dzd', 'errand_purchase_max_dzd'])
  if (error || !data) throw new Error('Frais de livraison introuvables')
  const byKey = new Map((data as Array<{ key: string; value: string }>).map((r) => [r.key, Number(r.value)]))
  const suggestedDzd = byKey.get('delivery_fee_dzd')
  if (suggestedDzd === undefined || !Number.isInteger(suggestedDzd) || suggestedDzd < 0) throw new Error('Frais de livraison invalides')
  const minDzd = byKey.get('delivery_fee_min_dzd') ?? 0
  const maxDzd = byKey.get('delivery_fee_max_dzd') ?? 100_000
  // Budget maximum que le livreur peut avancer pour des achats (livraison libre)
  const purchaseMaxDzd = byKey.get('errand_purchase_max_dzd') ?? 10_000
  // Distance (0036) : au-delà des km compris, tant par km
  const includedKm = byKey.get('delivery_fee_included_km') ?? 0
  const perKmDzd = byKey.get('delivery_fee_per_km_dzd') ?? 0
  return { suggestedDzd, minDzd, maxDzd, purchaseMaxDzd, includedKm, perKmDzd }
}
