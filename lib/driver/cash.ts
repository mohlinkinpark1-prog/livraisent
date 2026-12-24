/**
 * Caisse du livreur : il encaisse le total en espèces, garde sa livraison et
 * remet la part de la boutique, qui confirme l'avoir reçue (migration 0035).
 */
export type DueOrder = {
  id: string
  shop_amount_dzd: number
  delivered_at: string
  driver_id: string
  shop_id: string
  shop: { name: string; phone: string | null } | null
}

/** Ce qu'un livreur doit à une boutique. */
export type Due = {
  driverId: string
  shopId: string
  shopName: string | null
  shopPhone: string | null
  amountDzd: number
  orderIds: string[]
  /** Plus ancienne livraison pas encore réglée. */
  since: string
}

/** Regroupe par livreur et par boutique, le plus ancien d'abord. */
export function groupDues(rows: DueOrder[]): Due[] {
  const dues = new Map<string, Due>()
  for (const row of [...rows].sort((a, b) => a.delivered_at.localeCompare(b.delivered_at))) {
    const key = `${row.driver_id}:${row.shop_id}`
    const due = dues.get(key)
    if (due) {
      due.amountDzd += row.shop_amount_dzd
      due.orderIds.push(row.id)
    } else {
      dues.set(key, {
        driverId: row.driver_id,
        shopId: row.shop_id,
        shopName: row.shop?.name ?? null,
        shopPhone: row.shop?.phone ?? null,
        amountDzd: row.shop_amount_dzd,
        orderIds: [row.id],
        since: row.delivered_at,
      })
    }
  }
  return [...dues.values()]
}

export function totalDue(dues: Due[]): number {
  return dues.reduce((sum, d) => sum + d.amountDzd, 0)
}
