import { FR_DATE_LOCALE } from '@/lib/i18n/core'
/** Livraisons programmées : entre 45 min et 7 jours à l'avance, ouvertes aux livreurs 30 min avant. */
export const SCHEDULE_MIN_MINUTES = 45
export const SCHEDULE_MAX_DAYS = 7
export const SCHEDULE_OPEN_MINUTES = 30

/** Valeur d'un champ <input type="datetime-local"> (heure de l'appareil), à la minute. */
export function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Heure choisie valable ? Renvoie le message d'erreur à afficher, sinon null. */
export function scheduleError(when: Date, now: Date): string | null {
  if (Number.isNaN(when.getTime())) return 'Choisissez la date et l’heure'
  if (when.getTime() < now.getTime() + SCHEDULE_MIN_MINUTES * 60_000) return 'Programmez au moins 45 minutes à l’avance'
  if (when.getTime() > now.getTime() + SCHEDULE_MAX_DAYS * 86_400_000) return 'Programmez au plus 7 jours à l’avance'
  return null
}

/** « lun. 21 déc., 18:30 », heure d'Alger. */
export function formatSchedule(iso: string, locale = FR_DATE_LOCALE): string {
  return new Date(iso).toLocaleString(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Algiers',
  })
}

/** La course n'est pas encore visible des livreurs (ouverture 30 min avant). */
export function isUpcoming(order: { scheduled_for?: string | null; ready_at?: string | null }, now: Date): boolean {
  return !!order.scheduled_for && !!order.ready_at && Date.parse(order.ready_at) > now.getTime()
}
