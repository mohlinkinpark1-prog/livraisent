/**
 * Points à recharger : mêmes règles que la base (migration 0027), pour l'affichage.
 * 1 point = 10 DA, 1 point par tranche entière de 100 DA, 1 point au minimum.
 */
export type MyPoints = { balance: number; reserved: number; trialEndsAt: string; canAccept: boolean }
export type PointsPack = { amount_dzd: number; points: number }
export type PointsState =
  | { kind: 'trial'; daysLeft: number; ending: boolean }
  | { kind: 'ok' | 'low' | 'empty'; available: number }

const DAY_MS = 24 * 60 * 60 * 1000
/** Rappel affiché pendant la dernière semaine d'essai. */
export const TRIAL_REMINDER_DAYS = 7
/** Solde bas : environ 2 commandes de 2 000 DA pour une boutique, 5 courses pour un livreur. */
export const LOW_POINTS = { boutique: 40, livreur: 10 } as const

export function pointsCost(amountDzd: number): number {
  return Math.max(1, Math.floor(amountDzd / 100))
}

/** Points reçus par le livreur pour la réduction d'un code promo (0037). */
export function promoPoints(discountDzd: number): number {
  return Math.ceil(discountDzd / 10)
}

export function onTrial(points: MyPoints, now: Date): boolean {
  return Date.parse(points.trialEndsAt) > now.getTime()
}

export function pointsState(points: MyPoints, role: keyof typeof LOW_POINTS, now: Date): PointsState {
  if (onTrial(points, now)) {
    const daysLeft = Math.ceil((Date.parse(points.trialEndsAt) - now.getTime()) / DAY_MS)
    return { kind: 'trial', daysLeft, ending: daysLeft <= TRIAL_REMINDER_DAYS }
  }
  const available = points.balance - points.reserved
  if (!points.canAccept) return { kind: 'empty', available }
  return { kind: available < LOW_POINTS[role] ? 'low' : 'ok', available }
}

/** Une commande livrée : son coût normal, compté même pendant l'essai gratuit. */
export type PointsUse = { created_at: string; cost: number }
export type PointsDay = { day: string; points: number }

export const USAGE_DAYS = 7
/** En dessous, une moyenne ne veut rien dire : on n'annonce rien. */
const MIN_ORDERS = 3

const algiersDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Africa/Algiers' })

/** Points utilisés par jour (heure d'Alger) sur les 7 derniers jours, aujourd'hui en dernier. */
export function pointsByDay(uses: PointsUse[], now: Date): PointsDay[] {
  const days = Array.from({ length: USAGE_DAYS }, (_, i) => ({
    day: algiersDay(new Date(now.getTime() - (USAGE_DAYS - 1 - i) * DAY_MS)),
    points: 0,
  }))
  for (const use of uses) {
    const day = days.find((d) => d.day === algiersDay(new Date(use.created_at)))
    if (day) day.points += use.cost
  }
  return days
}

/** Ce que le solde permet, d'après les 7 derniers jours ; null sans assez de commandes. */
export function pointsForecast(available: number, uses: PointsUse[]): { orders: number; days: number } | null {
  if (uses.length < MIN_ORDERS || available <= 0) return null
  const used = uses.reduce((sum, u) => sum + u.cost, 0)
  return { orders: Math.floor((available * uses.length) / used), days: Math.floor((available * USAGE_DAYS) / used) }
}
