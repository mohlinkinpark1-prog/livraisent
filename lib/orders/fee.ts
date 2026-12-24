import type { DeliveryFeeRange } from '@/lib/queries/settings'

/**
 * Prix conseillé pour une distance : prix de départ jusqu'aux km compris, puis
 * tant par km, arrondi à 10 DA et gardé dans la fourchette. Distance inconnue
 * (pas encore d'adresse) = prix de départ.
 */
export function suggestedFee(range: DeliveryFeeRange, km: number | null): number {
  const extraKm = Math.max(0, (km ?? 0) - (range.includedKm ?? 0))
  if (extraKm === 0) return range.suggestedDzd
  const fee = range.suggestedDzd + Math.round((extraKm * (range.perKmDzd ?? 0)) / 10) * 10
  return Math.min(range.maxDzd, Math.max(range.minDzd, fee))
}
