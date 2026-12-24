import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PaymentInfoForm, PointsAccountActions, RechargeReview } from '@/components/admin/PointsActions'
import { RefreshButton } from '@/components/shop/RefreshButton'
import { requireRole } from '@/lib/auth/require-role'
import { FR_DATE_LOCALE } from '@/lib/i18n/core'
import { formatDzd } from '@/lib/money'
import { getPaymentInfo, getPendingRecharges, getPointsAccounts, getPointsPacks, type AdminPointsAccount } from '@/lib/queries/points'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Points · Wassalli' }

const when = (iso: string) =>
  new Date(iso).toLocaleString(FR_DATE_LOCALE, { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Algiers' })

const nameOf = (a: AdminPointsAccount) => a.user?.shops?.name ?? (a.user?.full_name || 'Sans nom')

async function PointsAdmin() {
  await requireRole('admin', '/admin/points')
  const supabase = await createServerSupabase() // appelle io() : l'heure ci-dessous est lue à la requête
  const [requests, accounts, packs, paymentInfo] = await Promise.all([
    getPendingRecharges(supabase),
    getPointsAccounts(supabase),
    getPointsPacks(supabase),
    getPaymentInfo(supabase),
  ])
  const now = new Date().getTime()
  const names = new Map(accounts.map((a) => [a.user_id, nameOf(a)]))

  return (
    <>
      {!paymentInfo && (
        <p role="alert" className="rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Indiquez d’abord où payer, en bas de cette page. Sans cela, personne ne sait où envoyer l’argent.
        </p>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">
          Recharges à confirmer <span className="text-base font-normal text-zinc-500">({requests.length})</span>
        </h2>
        {requests.length === 0 ? (
          <p className="text-zinc-500">Aucune demande en attente.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {requests.map((r) => (
              <li key={r.id} className="card flex flex-col gap-2 p-4 text-sm">
                <p className="text-base font-semibold">
                  {formatDzd(r.amount_dzd)} : {r.points} points
                </p>
                <p>
                  {r.user?.full_name || 'Sans nom'} ({r.user?.role ?? '?'}) · {r.user?.phone ?? 'sans téléphone'} · {when(r.created_at)}
                </p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  {r.method === 'baridimob' ? 'BaridiMob' : 'Espèces'}
                  {r.reference && ` · ${r.reference}`}
                </p>
                <RechargeReview requestId={r.id} amountDzd={r.amount_dzd} name={r.user?.full_name || 'cette personne'} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">
          Comptes <span className="text-base font-normal text-zinc-500">({accounts.length})</span>
        </h2>
        {accounts.length === 0 ? (
          <p className="text-zinc-500">Aucune boutique ni livreur validé.</p>
        ) : (
          <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">
            {accounts.map((a) => (
              <li key={a.user_id} className="flex flex-col gap-1 p-4 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-medium">
                    {names.get(a.user_id)} <span className="font-normal text-zinc-500">({a.user?.role ?? '?'})</span>
                  </p>
                  <p className="font-semibold tabular-nums">{a.balance} points</p>
                </div>
                <p className="text-zinc-500">
                  {a.user?.phone ?? 'sans téléphone'} · {Date.parse(a.trial_ends_at) > now ? 'essai jusqu’au' : 'essai terminé le'} {when(a.trial_ends_at)}
                </p>
                <PointsAccountActions userId={a.user_id} name={names.get(a.user_id) ?? ''} packs={packs} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">Où payer</h2>
        <div className="card p-4">
          <PaymentInfoForm initial={paymentInfo} />
        </div>
      </section>
    </>
  )
}

export default function AdminPointsPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl leading-tight font-bold text-balance">Points</h1>
        <RefreshButton />
      </header>
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <PointsAdmin />
      </Suspense>
    </main>
  )
}
