/**
 * Heures d'ouverture d'une boutique : 7 jours (0 = dimanche … 6 = samedi),
 * chacun null (fermé) ou { open, close } en « HH:MM », heure d'Alger.
 * Une fermeture avant l'ouverture passe minuit (18:00 → 02:00).
 * Miroir de private.within_opening_hours côté base.
 */
export type DayHours = { open: string; close: string }
export type OpeningHours = Array<DayHours | null>

export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] // lundi d'abord
export const DAY_NAMES = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/** Jour (0–6) et minute de la journée à Alger (UTC+1 toute l'année). */
function algiers(now: Date): { dow: number; minute: number } {
  const local = new Date(now.getTime() + 60 * 60 * 1000)
  return { dow: local.getUTCDay(), minute: local.getUTCHours() * 60 + local.getUTCMinutes() }
}

export function isValidHours(hours: unknown): hours is OpeningHours {
  return (
    Array.isArray(hours) &&
    hours.length === 7 &&
    hours.every((d) => d === null || (typeof d === 'object' && TIME.test(d.open) && TIME.test(d.close) && d.open !== d.close))
  )
}

/** Dans les heures d'ouverture à cet instant ? (true sans horaires) */
export function withinHours(hours: OpeningHours | null | undefined, now: Date): boolean {
  if (!hours) return true
  const { dow, minute } = algiers(now)
  const today = hours[dow]
  if (today) {
    const o = minutes(today.open)
    const c = minutes(today.close)
    if (o < c ? minute >= o && minute < c : minute >= o) return true
  }
  const yesterday = hours[(dow + 6) % 7]
  if (yesterday && minutes(yesterday.close) < minutes(yesterday.open) && minute < minutes(yesterday.close)) return true
  return false
}

/** Prochaine ouverture : aujourd'hui plus tard, ou dans 1 à 7 jours. null si jamais. */
export function nextOpening(hours: OpeningHours | null | undefined, now: Date): { inDays: number; dow: number; time: string } | null {
  if (!hours) return null
  const { dow, minute } = algiers(now)
  for (let inDays = 0; inDays <= 7; inDays++) {
    const d = (dow + inDays) % 7
    const day = hours[d]
    if (!day) continue
    if (inDays === 0 && minutes(day.open) <= minute) continue
    return { inDays, dow: d, time: day.open }
  }
  return null
}

type Translate = (key: string, vars?: Record<string, string | number>) => string

/** « Ouvre à 08:00 », « Ouvre demain à 08:00 », « Ouvre lundi à 08:00 ». */
export function openingLabel(hours: OpeningHours | null | undefined, now: Date, t: Translate): string | null {
  const next = nextOpening(hours, now)
  if (!next) return null
  if (next.inDays === 0) return t('Ouvre à {time}', { time: next.time })
  if (next.inDays === 1) return t('Ouvre demain à {time}', { time: next.time })
  return t('Ouvre {day} à {time}', { day: t(DAY_NAMES[next.dow]).toLowerCase(), time: next.time })
}
