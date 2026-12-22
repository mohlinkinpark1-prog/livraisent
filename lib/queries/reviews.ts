import type { SupabaseClient } from '@supabase/supabase-js'

/** Un avis reçu, anonyme : ni client, ni commande, ni jour précis. */
export type Review = { stars: number; comment: string | null; month: string }

/** Avis reçus par la personne connectée, les plus récents d'abord. */
export async function getMyReviews(supabase: SupabaseClient): Promise<Review[]> {
  const { data, error } = await supabase.rpc('get_my_reviews')
  if (error) throw new Error(`Impossible de charger les avis : ${error.message}`)
  return (data ?? []) as Review[]
}

/** Moyenne sur 5 (une décimale), et nombre d'avis par note de 5 à 1. */
export function summarize(reviews: Review[]): { average: number | null; counts: { stars: number; count: number }[] } {
  const counts = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: reviews.filter((r) => r.stars === stars).length }))
  if (reviews.length === 0) return { average: null, counts }
  const sum = reviews.reduce((total, r) => total + r.stars, 0)
  return { average: Math.round((sum / reviews.length) * 10) / 10, counts }
}
