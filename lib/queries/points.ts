import type { SupabaseClient } from '@supabase/supabase-js'
import { USAGE_DAYS, type MyPoints, type PointsPack, type PointsUse } from '@/lib/points'

export type PointsEntry = {
  id: string
  kind: 'recharge' | 'order' | 'adjustment' | 'promo'
  points: number
  cost: number | null
  amount_dzd: number | null
  order_id: string | null
  note: string | null
  created_at: string
}

export type RechargeRequest = {
  id: string
  amount_dzd: number
  points: number
  method: 'baridimob' | 'especes'
  reference: string | null
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'
  note: string | null
  created_at: string
}

export type AdminRecharge = RechargeRequest & { user: { full_name: string; phone: string | null; role: string } | null }

export type AdminPointsAccount = {
  user_id: string
  balance: number
  trial_ends_at: string
  user: { full_name: string; phone: string | null; role: string; shops: { name: string } | null } | null
}

/** Points du compte connecté ; null s'il n'a pas de compte de points. */
export async function getMyPoints(supabase: SupabaseClient): Promise<MyPoints | null> {
  const { data, error } = await supabase.rpc('get_my_points')
  if (error) throw new Error(`Impossible de charger vos points : ${error.message}`)
  const row = (data as Array<{ balance: number; reserved: number; trial_ends_at: string; can_accept: boolean }> | null)?.[0]
  return row ? { balance: row.balance, reserved: row.reserved, trialEndsAt: row.trial_ends_at, canAccept: row.can_accept } : null
}

export async function getPointsPacks(supabase: SupabaseClient): Promise<PointsPack[]> {
  const { data, error } = await supabase.from('points_packs').select('amount_dzd, points').order('amount_dzd')
  if (error) throw new Error(`Impossible de charger les recharges : ${error.message}`)
  return (data ?? []) as PointsPack[]
}

/** Où payer une recharge (texte saisi par l'admin), vide tant qu'il n'est pas rempli. */
export async function getPaymentInfo(supabase: SupabaseClient): Promise<string> {
  const { data } = await supabase
    .from('platform_settings')
    .select('value')
    .eq('key', 'points_payment_info')
    .maybeSingle<{ value: string }>()
  return data?.value ?? ''
}

export async function getMyPointsEntries(supabase: SupabaseClient, userId: string): Promise<PointsEntry[]> {
  const { data, error } = await supabase
    .from('points_entries')
    .select('id, kind, points, cost, amount_dzd, order_id, note, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw new Error(`Impossible de charger l'historique : ${error.message}`)
  return (data ?? []) as PointsEntry[]
}

/** Commandes livrées des 7 derniers jours, avec leur coût en points. */
export async function getMyPointsUses(supabase: SupabaseClient, userId: string, now: Date): Promise<PointsUse[]> {
  const { data } = await supabase
    .from('points_entries')
    .select('created_at, cost')
    .eq('user_id', userId)
    .eq('kind', 'order')
    .not('cost', 'is', null)
    .gte('created_at', new Date(now.getTime() - USAGE_DAYS * 24 * 60 * 60 * 1000).toISOString())
    .order('created_at', { ascending: false })
    .limit(1000)
  return (data ?? []) as PointsUse[]
}

/** Dernière demande de recharge (en attente, confirmée ou refusée). */
export async function getMyLastRecharge(supabase: SupabaseClient, userId: string): Promise<RechargeRequest | null> {
  const { data } = await supabase
    .from('recharge_requests')
    .select('id, amount_dzd, points, method, reference, status, note, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle<RechargeRequest>()
  return data ?? null
}

/** Demandes à confirmer, les plus anciennes d'abord (RLS : admin). */
export async function getPendingRecharges(supabase: SupabaseClient): Promise<AdminRecharge[]> {
  const { data, error } = await supabase
    .from('recharge_requests')
    .select('id, amount_dzd, points, method, reference, status, note, created_at, user:profiles!recharge_requests_user_id_fkey(full_name, phone, role)')
    .eq('status', 'pending')
    .order('created_at')
    .limit(100)
  if (error) throw new Error(`Impossible de charger les recharges : ${error.message}`)
  return (data ?? []) as unknown as AdminRecharge[]
}

export async function getPointsAccounts(supabase: SupabaseClient): Promise<AdminPointsAccount[]> {
  const { data, error } = await supabase
    .from('points_accounts')
    .select('user_id, balance, trial_ends_at, user:profiles!points_accounts_user_id_fkey(full_name, phone, role, shops(name))')
    .order('balance')
    .limit(500)
  if (error) throw new Error(`Impossible de charger les comptes : ${error.message}`)
  return (data ?? []) as unknown as AdminPointsAccount[]
}
