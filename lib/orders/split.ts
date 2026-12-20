export type Split = { shopDzd: number; driverDzd: number; platformDzd: number; totalDzd: number }

/**
 * Partage de l'argent encaissé par le livreur. Même règle que create_order :
 * commission = round(sous-total × % / 100) ; la boutique reçoit le sous-total
 * moins la commission, le livreur garde les frais de livraison.
 */
export function computeSplit(subtotalDzd: number, deliveryFeeDzd: number, commissionPct: number): Split {
  if (!Number.isInteger(subtotalDzd) || subtotalDzd < 0) throw new Error('Sous-total invalide')
  if (!Number.isInteger(deliveryFeeDzd) || deliveryFeeDzd < 0) throw new Error('Frais de livraison invalides')
  if (!Number.isFinite(commissionPct) || commissionPct < 0 || commissionPct > 100) throw new Error('Commission invalide')

  // Postgres arrondit les .5 en s'éloignant de zéro, comme Math.round pour des positifs
  const platformDzd = Math.round((subtotalDzd * commissionPct) / 100)
  return {
    shopDzd: subtotalDzd - platformDzd,
    driverDzd: deliveryFeeDzd,
    platformDzd,
    totalDzd: subtotalDzd + deliveryFeeDzd,
  }
}
