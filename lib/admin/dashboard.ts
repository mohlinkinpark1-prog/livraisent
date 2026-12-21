import { dayStartMs } from '@/lib/driver/earnings'

const DAY_MS = 24 * 60 * 60 * 1000

export type DashOrder = {
  status: string
  kind: 'shop' | 'errand'
  created_at: string
  total_dzd: number
  platform_amount_dzd: number
  shop_id: string | null
  driver_id: string | null
  shop: { name: string } | null
}

export type DashDay = { start: string; created: number; delivered: number; cancelled: number; volumeDzd: number }

export type Dashboard = {
  days: DashDay[]
  /** 30 derniers jours */
  month: {
    created: number
    delivered: number
    cancelled: number
    volumeDzd: number
    platformDzd: number
    errandShare: number
    activeDrivers: number
    newUsers: number
  }
  topShops: Array<{ name: string; delivered: number; volumeDzd: number }>
  /** Heure (0–23, Alger) → commandes créées sur 30 jours */
  byHour: number[]
}

export function dashboardSince(now: Date): string {
  return new Date(dayStartMs(now) - 29 * DAY_MS).toISOString()
}

/** Chiffres de la plateforme : commandes, volume livré, commission, boutiques, heures de pointe. */
export function summarizeDashboard(orders: DashOrder[], newUsers: number, now: Date): Dashboard {
  const today = dayStartMs(now)
  const delivered = orders.filter((o) => o.status === 'delivered')
  const days = Array.from({ length: 14 }, (_, i) => {
    const from = today - (13 - i) * DAY_MS
    const inside = orders.filter((o) => {
      const t = Date.parse(o.created_at)
      return t >= from && t < from + DAY_MS
    })
    const done = inside.filter((o) => o.status === 'delivered')
    return {
      start: new Date(from).toISOString(),
      created: inside.length,
      delivered: done.length,
      cancelled: inside.filter((o) => o.status === 'cancelled').length,
      volumeDzd: done.reduce((s, o) => s + o.total_dzd, 0),
    }
  })

  const shops = new Map<string, { name: string; delivered: number; volumeDzd: number }>()
  for (const o of delivered) {
    if (!o.shop_id) continue
    const s = shops.get(o.shop_id) ?? { name: o.shop?.name ?? 'Boutique', delivered: 0, volumeDzd: 0 }
    s.delivered += 1
    s.volumeDzd += o.total_dzd
    shops.set(o.shop_id, s)
  }

  const byHour = Array.from({ length: 24 }, () => 0)
  for (const o of orders) byHour[new Date(Date.parse(o.created_at) + 60 * 60 * 1000).getUTCHours()] += 1

  return {
    days,
    month: {
      created: orders.length,
      delivered: delivered.length,
      cancelled: orders.filter((o) => o.status === 'cancelled').length,
      volumeDzd: delivered.reduce((s, o) => s + o.total_dzd, 0),
      platformDzd: delivered.reduce((s, o) => s + o.platform_amount_dzd, 0),
      errandShare: orders.length ? orders.filter((o) => o.kind === 'errand').length / orders.length : 0,
      activeDrivers: new Set(delivered.map((o) => o.driver_id).filter(Boolean)).size,
      newUsers,
    },
    topShops: [...shops.values()].sort((a, b) => b.delivered - a.delivered || b.volumeDzd - a.volumeDzd).slice(0, 5),
    byHour,
  }
}
