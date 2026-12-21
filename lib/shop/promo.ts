/** Prix payé aujourd'hui : prix promo tant que la promotion court. Miroir de private.effective_price. */
export type Priced = { price_dzd: number; promo_price_dzd?: number | null; promo_ends_at?: string | null }

export function promoActive(p: Priced, now: Date = new Date()): boolean {
  return (
    p.promo_price_dzd != null &&
    p.promo_price_dzd < p.price_dzd &&
    (p.promo_ends_at == null || Date.parse(p.promo_ends_at) > now.getTime())
  )
}

export function effectivePrice(p: Priced, now: Date = new Date()): number {
  return promoActive(p, now) ? p.promo_price_dzd! : p.price_dzd
}

/** Réduction en pourcentage, arrondie : 600 → 500 = 17 %. */
export function discountPct(p: Priced): number {
  return p.promo_price_dzd ? Math.round((1 - p.promo_price_dzd / p.price_dzd) * 100) : 0
}
