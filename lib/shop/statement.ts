/** Relevé des ventes d'une boutique pour un mois, à l'heure d'Alger (UTC+1, sans heure d'été). */
export type StatementOrder = {
  id: string
  delivered_at: string
  shop_amount_dzd: number
  shop_paid_at: string | null
  items: Array<{ product_name: string; quantity: number }>
}

export type Statement = { orders: number; salesDzd: number; receivedDzd: number; dueDzd: number }

const HOUR = 60 * 60 * 1000

export function currentMonth(now: Date): string {
  return new Date(now.getTime() + HOUR).toISOString().slice(0, 7)
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7)
}

/** Mois demandé dans l'adresse ; le mois en cours s'il est absent, mal écrit ou à venir. */
export function parseMonth(raw: string | undefined, now: Date): string {
  const current = currentMonth(now)
  return raw && /^20\d\d-(0[1-9]|1[0-2])$/.test(raw) && raw <= current ? raw : current
}

/** Début compris, fin exclue. */
export function monthRange(month: string): { from: string; to: string } {
  const start = (m: string) => new Date(Date.parse(`${m}-01T00:00:00Z`) - HOUR).toISOString()
  return { from: start(month), to: start(shiftMonth(month, 1)) }
}

export function summarize(orders: StatementOrder[]): Statement {
  const sum = (list: StatementOrder[]) => list.reduce((n, o) => n + o.shop_amount_dzd, 0)
  const salesDzd = sum(orders)
  const receivedDzd = sum(orders.filter((o) => o.shop_paid_at))
  return { orders: orders.length, salesDzd, receivedDzd, dueDzd: salesDzd - receivedDzd }
}

export function itemsLabel(o: StatementOrder): string {
  return o.items.map((i) => `${i.quantity} × ${i.product_name}`).join(', ')
}
