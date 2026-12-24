import { DAY_NAMES, WEEK_ORDER } from '@/lib/shop/hours'

/** Jours comme dans la base (0057) : 1 = lundi … 7 = dimanche. */
export const REPEAT_DAYS = WEEK_ORDER.map((d) => ({ iso: d === 0 ? 7 : d, name: DAY_NAMES[d] }))

export type Repeat = { days: number[]; time: string }

/** Heure envoyée par la base (« 07:00:00 ») pour un champ d'heure (« 07:00 »). */
export function shortTime(time: string): string {
  return time.slice(0, 5)
}
