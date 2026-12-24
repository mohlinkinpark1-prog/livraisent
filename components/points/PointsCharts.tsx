import { dateLocale, type Locale, type T } from '@/lib/i18n/core'
import type { PointsDay } from '@/lib/points'

/** Demi-cadran : le chiffre est dans le texte, l'arc n'est qu'un repère. */
export function PointsGauge({ value, max, label }: { value: number; max: number; label: string }) {
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) * 100 : 0
  const arc = 'M17 104 A88 88 0 0 1 193 104'
  return (
    <div className="relative w-52">
      <svg aria-hidden viewBox="0 0 210 116" fill="none" strokeWidth={16} strokeLinecap="round">
        <path d={arc} className="stroke-zinc-300 dark:stroke-zinc-700" />
        {share > 0 && <path d={arc} pathLength={100} strokeDasharray={`${share} 200`} className="stroke-accent" />}
      </svg>
      <p className="absolute inset-x-0 bottom-0">
        <bdi className="block text-5xl leading-none font-bold tabular-nums">{value}</bdi>
        <span className="text-sm text-zinc-500">{label}</span>
      </p>
    </div>
  )
}

/** Points utilisés par jour : seuls le plus fort et aujourd'hui portent leur chiffre. */
export function PointsWeek({ days, trial, t, locale }: { days: PointsDay[]; trial: boolean; t: T; locale: Locale }) {
  const top = Math.max(...days.map((d) => d.points))
  const total = days.reduce((sum, d) => sum + d.points, 0)
  const peak = days.findIndex((d) => d.points === top)
  // Midi UTC : le même jour à Alger
  const name = (day: string, weekday: 'short' | 'long') =>
    new Date(`${day}T12:00:00Z`).toLocaleDateString(dateLocale(locale), { weekday, timeZone: 'Africa/Algiers' })
  return (
    <section className="card flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold">{t('Points utilisés, 7 jours')}</h2>
        <bdi className="text-xl font-bold tabular-nums">{total}</bdi>
      </div>
      {trial && <p className="-mt-2 text-sm text-zinc-500">{t('Gratuits pendant l’essai : voici ce qu’ils auraient coûté.')}</p>}
      <ul className="grid grid-cols-7 gap-2 text-center text-xs">
        {days.map((d, i) => {
          const today = i === days.length - 1
          return (
            <li key={d.day} title={`${name(d.day, 'long')} : ${t('{n} points', { n: d.points })}`} className="flex flex-col items-center gap-1">
              <span className="sr-only">
                {name(d.day, 'long')} : {t('{n} points', { n: d.points })}
              </span>
              <span aria-hidden className="flex h-24 w-full flex-col items-center justify-end border-b border-zinc-300 dark:border-zinc-700">
                {(i === peak || today) && d.points > 0 && <span className="font-semibold tabular-nums">{d.points}</span>}
                <span
                  className={`w-6 max-w-full rounded-t ${today ? 'bg-accent' : 'bg-brand dark:bg-[#8494ad]'}`}
                  style={{ height: `${(d.points / top) * 78}%` }}
                />
              </span>
              <span aria-hidden className={today ? 'font-bold' : 'text-zinc-500'}>
                {today ? t('Auj.') : name(d.day, 'short')}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
