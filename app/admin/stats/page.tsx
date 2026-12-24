import type { Metadata } from 'next'
import { Suspense } from 'react'
import { requireRole } from '@/lib/auth/require-role'
import { formatDzd } from '@/lib/money'
import { getAdminDashboard } from '@/lib/queries/admin'
import { createServerSupabase } from '@/lib/supabase/server'
import { FR_DATE_LOCALE } from '@/lib/i18n/core'

export const metadata: Metadata = { title: 'Statistiques · Wassalli' }

function Tile({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="card p-4">
      <p className="text-2xl leading-tight font-extrabold tabular-nums">{value}</p>
      <p className="text-sm text-zinc-500">{label}</p>
    </div>
  )
}

async function Dashboard() {
  await requireRole('admin', '/admin/stats')
  const supabase = await createServerSupabase() // appelle io() : l'heure ci-dessous est lue à la requête
  const d = await getAdminDashboard(supabase, new Date())
  const m = d.month
  const maxDay = Math.max(1, ...d.days.map((x) => x.created))
  const maxHour = Math.max(1, ...d.byHour)
  const day = (iso: string) => new Date(iso).toLocaleDateString(FR_DATE_LOCALE, { weekday: 'short', day: 'numeric', timeZone: 'Africa/Algiers' })
  const pct = (x: number) => `${Math.round(x * 100)} %`

  return (
    <>
      <section aria-label="30 derniers jours" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile value={m.created} label="commandes créées" />
        <Tile value={m.delivered} label="livrées" />
        <Tile value={m.created ? pct(m.cancelled / m.created) : '0 %'} label="annulées" />
        <Tile value={formatDzd(m.volumeDzd)} label="volume livré" />
        <Tile value={formatDzd(m.rechargesDzd)} label="recharges encaissées" />
        <Tile value={m.activeDrivers} label="livreurs actifs" />
        <Tile value={m.newUsers} label="nouveaux inscrits" />
        <Tile value={pct(m.errandShare)} label="livraisons libres" />
      </section>
      <p className="-mt-2 text-xs text-zinc-500">Sur les 30 derniers jours, heure d’Alger.</p>

      <section className="card flex flex-col gap-3 p-4">
        <h2 className="text-lg font-bold">Commandes par jour (14 jours)</h2>
        <ul className="flex flex-col gap-1.5">
          {d.days.map((x) => (
            <li key={x.start} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 text-sm">
              <span className="text-zinc-500">{day(x.start)}</span>
              <span className="flex h-3 overflow-hidden rounded-full bg-brand-soft" aria-hidden>
                <span className="h-full bg-link" style={{ width: `${(x.delivered / maxDay) * 100}%` }} />
                <span className="h-full bg-red-400" style={{ width: `${(x.cancelled / maxDay) * 100}%` }} />
                <span className="h-full bg-zinc-300 dark:bg-zinc-600" style={{ width: `${((x.created - x.delivered - x.cancelled) / maxDay) * 100}%` }} />
              </span>
              <span className="text-end tabular-nums">
                {x.delivered}/{x.created} · {formatDzd(x.volumeDzd)}
              </span>
            </li>
          ))}
        </ul>
        <p className="flex flex-wrap gap-3 text-xs text-zinc-500">
          <span><span className="me-1 inline-block h-2 w-2 rounded-full bg-link" />livrées</span>
          <span><span className="me-1 inline-block h-2 w-2 rounded-full bg-red-400" />annulées</span>
          <span><span className="me-1 inline-block h-2 w-2 rounded-full bg-zinc-300" />en cours / autres</span>
        </p>
      </section>

      <section className="card flex flex-col gap-3 p-4">
        <h2 className="text-lg font-bold">Heures de pointe (30 jours)</h2>
        <div className="flex h-24 items-end gap-0.5" aria-label="Commandes par heure">
          {d.byHour.map((n, h) => (
            <div key={h} className="flex flex-1 flex-col items-center gap-1" title={`${h} h : ${n} commandes`}>
              <div className="w-full rounded-t bg-link" style={{ height: `${(n / maxHour) * 80}px` }} />
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[11px] text-zinc-500 tabular-nums">
          <span>0 h</span>
          <span>6 h</span>
          <span>12 h</span>
          <span>18 h</span>
          <span>23 h</span>
        </div>
      </section>

      <section className="card flex flex-col gap-2 p-4">
        <h2 className="text-lg font-bold">Meilleures boutiques (30 jours)</h2>
        {d.topShops.length === 0 ? (
          <p className="text-sm text-zinc-500">Pas encore de commande livrée.</p>
        ) : (
          <ol className="divide-y divide-black/5 dark:divide-white/10">
            {d.topShops.map((s, i) => (
              <li key={s.name + i} className="flex justify-between gap-3 py-2 text-sm">
                <span>
                  <span className="me-2 text-zinc-500">{i + 1}.</span>
                  {s.name}
                </span>
                <span className="tabular-nums">
                  {s.delivered} livrées · {formatDzd(s.volumeDzd)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  )
}

export default function AdminStatsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <h1 className="text-3xl leading-tight font-bold text-balance">Statistiques</h1>
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <Dashboard />
      </Suspense>
    </main>
  )
}
