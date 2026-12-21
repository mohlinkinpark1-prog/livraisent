/**
 * Gains du livreur, comptés en heure d'Alger (UTC+1 toute l'année).
 * Le gain d'une course est ce que le livreur garde : sa part, moins les
 * achats qu'il a avancés pour le client (simple remboursement).
 */

const ALGIERS_OFFSET_MS = 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export type EarningRow = {
  delivered_at: string
  driver_amount_dzd: number
  purchase_amount_dzd: number | null
}

export type EarningBucket = { start: string; earnedDzd: number; delivered: number }

export type EarningsSummary = {
  today: EarningBucket
  week: EarningBucket
  /** 7 derniers jours, du plus ancien à aujourd'hui */
  days: EarningBucket[]
  /** 4 dernières semaines (lundi → dimanche), de la plus ancienne à la semaine en cours */
  weeks: EarningBucket[]
}

/** Ce que le livreur garde sur une course livrée. */
export function earningOf(row: { driver_amount_dzd: number; purchase_amount_dzd?: number | null }): number {
  return Math.max(0, row.driver_amount_dzd - (row.purchase_amount_dzd ?? 0))
}

/** Minuit (heure d'Alger) du jour de `at`, en millisecondes UTC. */
export function dayStartMs(at: Date): number {
  const local = new Date(at.getTime() + ALGIERS_OFFSET_MS)
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - ALGIERS_OFFSET_MS
}

/** Lundi minuit (heure d'Alger) de la semaine de `at`, en millisecondes UTC. */
function weekStartMs(at: Date): number {
  const start = dayStartMs(at)
  const weekday = new Date(start + ALGIERS_OFFSET_MS).getUTCDay() // 0 = dimanche
  return start - ((weekday + 6) % 7) * DAY_MS
}

/** Début de la plus ancienne semaine affichée : à charger depuis la base. */
export function earningsSince(now: Date): string {
  return new Date(weekStartMs(now) - 3 * 7 * DAY_MS).toISOString()
}

function bucket(rows: EarningRow[], from: number, to: number): EarningBucket {
  const inside = rows.filter((r) => {
    const t = Date.parse(r.delivered_at)
    return t >= from && t < to
  })
  return {
    start: new Date(from).toISOString(),
    earnedDzd: inside.reduce((sum, r) => sum + earningOf(r), 0),
    delivered: inside.length,
  }
}

/** Regroupe les courses livrées par jour et par semaine. */
export function summarizeEarnings(rows: EarningRow[], now: Date): EarningsSummary {
  const today = dayStartMs(now)
  const week = weekStartMs(now)
  const days = Array.from({ length: 7 }, (_, i) => {
    const from = today - (6 - i) * DAY_MS
    return bucket(rows, from, from + DAY_MS)
  })
  const weeks = Array.from({ length: 4 }, (_, i) => {
    const from = week - (3 - i) * 7 * DAY_MS
    return bucket(rows, from, from + 7 * DAY_MS)
  })
  return { today: days[6], week: weeks[3], days, weeks }
}
