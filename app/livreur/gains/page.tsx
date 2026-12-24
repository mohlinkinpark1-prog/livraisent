import type { Metadata } from 'next'
import { Suspense } from 'react'
import { requireRole } from '@/lib/auth/require-role'
import { DriverCash } from '@/components/driver/DriverCash'
import type { EarningBucket } from '@/lib/driver/earnings'
import { dateLocale, translator, type T } from '@/lib/i18n/core'
import { getLocale, getT } from '@/lib/i18n/server'
import { formatDzd } from '@/lib/money'
import { getCashToday, getDues } from '@/lib/queries/cash'
import { getDriverEarnings } from '@/lib/queries/driver'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Mes gains · Wassalli' }

function courses(t: T, n: number) {
  return t(n > 1 ? '{n} courses livrées' : '{n} course livrée', { n })
}

function Total({ label, bucket, t }: { label: string; bucket: EarningBucket; t: T }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{formatDzd(bucket.earnedDzd)}</p>
      <p className="text-sm text-zinc-500">{courses(t, bucket.delivered)}</p>
    </div>
  )
}

async function EarningsContent() {
  const profile = await requireRole('livreur', '/livreur/gains')
  const supabase = await createServerSupabase() // appelle io() : l'heure ci-dessous est lue à la requête
  const now = new Date()
  const [summary, cashToday, dues] = await Promise.all([
    getDriverEarnings(supabase, profile.id, now),
    getCashToday(supabase, profile.id, now),
    getDues(supabase, { driverId: profile.id }),
  ])
  const locale = await getLocale()
  const t = translator(locale)
  const fmt = dateLocale(locale)
  const weekday = (iso: string) => new Date(iso).toLocaleDateString(fmt, { weekday: 'short', timeZone: 'Africa/Algiers' })
  const dayMonth = (iso: string) => new Date(iso).toLocaleDateString(fmt, { day: 'numeric', month: 'short', timeZone: 'Africa/Algiers' })
  const max = Math.max(1, ...summary.days.map((d) => d.earnedDzd))

  return (
    <>
      <DriverCash cashTodayDzd={cashToday} dues={dues} t={t} />

      <section className="grid grid-cols-2 gap-3">
        <Total label={t('Aujourd’hui')} bucket={summary.today} t={t} />
        <Total label={t('Cette semaine')} bucket={summary.week} t={t} />
      </section>

      <section className="card flex flex-col gap-3 p-4">
        <h2 className="font-medium">{t('7 derniers jours')}</h2>
        <ul className="flex flex-col gap-2">
          {summary.days.map((d, i) => (
            <li key={d.start} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 text-sm">
              <span className={i === 6 ? 'font-semibold' : 'text-zinc-500'}>{i === 6 ? t('Aujourd’hui') : weekday(d.start)}</span>
              <span className="h-3 overflow-hidden rounded-full bg-black/[0.05] dark:bg-white/[0.08]" aria-hidden>
                <span className="block h-full rounded-full bg-brand" style={{ width: `${(d.earnedDzd / max) * 100}%` }} />
              </span>
              <span className="text-end tabular-nums">
                {formatDzd(d.earnedDzd)}
                <span className="text-zinc-500"> · {d.delivered}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card flex flex-col gap-2 p-4">
        <h2 className="font-medium">{t('Par semaine')}</h2>
        <ul className="divide-y divide-black/5 dark:divide-white/10">
          {[...summary.weeks].reverse().map((w, i) => (
            <li key={w.start} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span>{i === 0 ? t('Cette semaine') : t('Semaine du {date}', { date: dayMonth(w.start) })}</span>
              <span className="text-end tabular-nums">
                <span className="font-semibold">{formatDzd(w.earnedDzd)}</span>
                <span className="block text-xs text-zinc-500">{courses(t, w.delivered)}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-xs text-zinc-500">{t('Gains hors achats remboursés par les clients, en heure d’Alger.')}</p>
    </>
  )
}

export default async function DriverEarningsPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <h1 className="text-3xl font-bold">{t('Mes gains')}</h1>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <EarningsContent />
      </Suspense>
    </main>
  )
}
