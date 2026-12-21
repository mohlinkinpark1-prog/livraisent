import type { Metadata } from 'next'
import { Suspense } from 'react'
import { requireRole } from '@/lib/auth/require-role'
import { getDriverRanking } from '@/lib/queries/ranking'
import { formatDeliveries, formatRating } from '@/lib/queries/user-cards'
import { createServerSupabase } from '@/lib/supabase/server'
import { getT } from '@/lib/i18n/server'

export const metadata: Metadata = { title: 'Classement des livreurs · Wassalli' }

async function RankingContent() {
  const t = await getT()
  await requireRole(['client', 'livreur', 'boutique', 'admin'], '/classement')
  const supabase = await createServerSupabase()
  const drivers = await getDriverRanking(supabase)
  if (drivers.length === 0) return <p className="text-zinc-600 dark:text-zinc-400">{t('Aucun livreur vérifié pour le moment.')}</p>
  return (
    <ol className="card divide-y divide-zinc-200 dark:divide-zinc-800">
      {drivers.map((d) => (
        <li key={d.id} className="flex items-center gap-4 p-4">
          <span className={`w-8 text-center text-xl font-bold tabular-nums ${d.rank <= 3 ? 'text-link' : 'text-zinc-500'}`}>{d.rank}</span>
          <span className="flex flex-col text-sm">
            <span className="font-medium">
              {d.first_name ?? t('Livreur')} <span className="font-normal text-zinc-500">· {t(d.vehicle_type)}</span>
            </span>
            <span className="text-zinc-600 dark:text-zinc-400">
              {formatRating(d, t)} · {formatDeliveries({ role: 'livreur', deliveries_count: d.deliveries_count }, t)}
            </span>
          </span>
        </li>
      ))}
    </ol>
  )
}

export default async function RankingPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <header>
        <h1 className="text-3xl font-bold">{t('Classement des livreurs')}</h1>
        <p className="text-sm text-zinc-500">{t('Par note des clients. Seuls le prénom et le véhicule sont affichés, jamais le téléphone.')}</p>
      </header>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <RankingContent />
      </Suspense>
    </main>
  )
}
