import { dayStartMs } from '@/lib/driver/earnings'

const DAY_MS = 24 * 60 * 60 * 1000

export type StatOrder = {
  status: string
  created_at: string
  shop_amount_dzd: number
  items: Array<{ product_name: string; quantity: number; line_total_dzd: number }>
}

export type DayStat = { start: string; orders: number; salesDzd: number }

export type ShopStats = {
  today: DayStat
  days: DayStat[]
  /** 30 derniers jours */
  month: { orders: number; salesDzd: number; cancelled: number; averageDzd: number }
  topProducts: Array<{ name: string; quantity: number; salesDzd: number }>
}

/** Début de la période chargée : il y a 30 jours, minuit à Alger. */
export function statsSince(now: Date): string {
  return new Date(dayStartMs(now) - 29 * DAY_MS).toISOString()
}

/** Ventes de la boutique : commandes livrées (sa part), annulations, meilleurs produits. */
export function summarizeShopStats(orders: StatOrder[], now: Date): ShopStats {
  const delivered = orders.filter((o) => o.status === 'delivered')
  const today = dayStartMs(now)
  const days = Array.from({ length: 7 }, (_, i) => {
    const from = today - (6 - i) * DAY_MS
    const inside = delivered.filter((o) => {
      const t = Date.parse(o.created_at)
      return t >= from && t < from + DAY_MS
    })
    return { start: new Date(from).toISOString(), orders: inside.length, salesDzd: inside.reduce((s, o) => s + o.shop_amount_dzd, 0) }
  })

  const products = new Map<string, { name: string; quantity: number; salesDzd: number }>()
  for (const o of delivered) {
    for (const item of o.items) {
      const p = products.get(item.product_name) ?? { name: item.product_name, quantity: 0, salesDzd: 0 }
      p.quantity += item.quantity
      p.salesDzd += item.line_total_dzd
      products.set(item.product_name, p)
    }
  }
  const salesDzd = delivered.reduce((s, o) => s + o.shop_amount_dzd, 0)
  return {
    today: days[6],
    days,
    month: {
      orders: delivered.length,
      salesDzd,
      cancelled: orders.filter((o) => o.status === 'cancelled').length,
      averageDzd: delivered.length ? Math.round(salesDzd / delivered.length) : 0,
    },
    topProducts: [...products.values()].sort((a, b) => b.quantity - a.quantity || b.salesDzd - a.salesDzd).slice(0, 5),
  }
}
