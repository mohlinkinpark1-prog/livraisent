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
