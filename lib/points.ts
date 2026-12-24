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
