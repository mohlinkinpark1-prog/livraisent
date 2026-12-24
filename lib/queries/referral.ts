import type { SupabaseClient } from '@supabase/supabase-js'

/** Code à partager et amis dont la première commande est livrée. */
export type Referral = { code: string; discount_dzd: number; friends: number }
/** Réduction gagnée en parrainant, pas encore utilisée. */
export type Reward = { code: string; discount_dzd: number }

/** null pour un invité ou un compte sans numéro (la base décide). */
export async function getMyReferral(supabase: SupabaseClient): Promise<Referral | null> {
  const { data } = await supabase.rpc('my_referral')
  return (data as Referral[] | null)?.[0] ?? null
}

export async function getMyRewards(supabase: SupabaseClient): Promise<Reward[]> {
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return []
  const { data } = await supabase.rpc('my_rewards')
  return (data ?? []) as Reward[]
}

export async function getReferralStats(supabase: SupabaseClient): Promise<{ friends: number; given_dzd: number }> {
  const { data, error } = await supabase.rpc('admin_referral_stats')
  if (error) throw new Error(`Impossible de charger le parrainage : ${error.message}`)
  return (data as Array<{ friends: number; given_dzd: number }>)[0]
}
