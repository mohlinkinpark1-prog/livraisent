import type { SupabaseClient } from '@supabase/supabase-js'

/** Fiche publique : prénom, note, courses livrées, véhicule. Jamais de contact. */
export type UserCard = {
  id: string
  first_name: string | null
  role: string
  rating_avg: number | null
  rating_count: number
  deliveries_count: number
  vehicle_type: string | null
  /** Client qui a commandé sans compte : il ne peut pas être noté. */
  is_guest?: boolean
}

export type MyRating = { stars: number; comment: string | null }

/** Fiches publiques de plusieurs comptes, par id (50 au plus). */
export async function getUserCards(supabase: SupabaseClient, ids: (string | null | undefined)[]): Promise<Record<string, UserCard>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))].slice(0, 50)
  if (unique.length === 0) return {}
  const { data } = await supabase.rpc('get_user_cards', { p_ids: unique })
  const cards: Record<string, UserCard> = {}
  for (const row of (data ?? []) as UserCard[]) {
    cards[row.id] = { ...row, rating_avg: row.rating_avg === null ? null : Number(row.rating_avg) }
  }
  return cards
}

/** La note que j'ai laissée sur cette commande, ou null (RLS : les miennes). */
export async function getMyRating(supabase: SupabaseClient, orderId: string, userId: string): Promise<MyRating | null> {
  const { data } = await supabase
    .from('ratings')
    .select('stars, comment')
    .eq('order_id', orderId)
    .eq('rater_id', userId)
    .maybeSingle()
  return (data as MyRating | null) ?? null
}

/** « 4,6 ★ (12 avis) », ou « Nouveau » sans note. */
export function formatRating(card: Pick<UserCard, 'rating_avg' | 'rating_count'>): string {
  if (card.rating_avg === null || card.rating_count === 0) return 'Nouveau, pas encore noté'
  const avg = card.rating_avg.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  return `${avg} ★ (${card.rating_count} avis)`
}

/** « 1 course », « 12 courses » (livreur) ou « 3 commandes » (client). */
export function formatDeliveries(card: Pick<UserCard, 'role' | 'deliveries_count'>): string {
  const n = card.deliveries_count
  const word = card.role === 'livreur' ? 'course' : 'commande'
  return `${n} ${word}${n > 1 ? 's' : ''} ${card.role === 'livreur' ? 'livrée' : 'reçue'}${n > 1 ? 's' : ''}`
}
