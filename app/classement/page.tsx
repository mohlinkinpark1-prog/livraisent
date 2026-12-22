import { MessageSquareText } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { Stars } from '@/components/ratings/Stars'
import { requireRole } from '@/lib/auth/require-role'
import { getDriverRanking } from '@/lib/queries/ranking'
import { formatDeliveries, formatRating } from '@/lib/queries/user-cards'
import { createServerSupabase } from '@/lib/supabase/server'
import { getT } from '@/lib/i18n/server'

export const metadata: Metadata = { title: 'Classement des livreurs · Wassalli' }

async function RankingContent() {
  const t = await getT()
  const profile = await requireRole(['client', 'livreur', 'boutique', 'admin'], '/classement')
  const supabase = await createServerSupabase()
  const drivers = await getDriverRanking(supabase)
  if (drivers.length === 0) return <p className="text-zinc-600 dark:text-zinc-400">{t('Aucun livreur vérifié pour le moment.')}</p>
  return (
    <>
      {profile.role === 'livreur' && (
        <Link href="/livreur/avis" className="btn-ghost self-start">
          <MessageSquareText aria-hidden className="h-5 w-5" />
          {t('Voir mes avis')}
        </Link>
      )}
      <ol className="card divide-y divide-zinc-200 dark:divide-zinc-800">
        {drivers.map((d) => (
          <li key={d.id} className="flex items-center gap-4 p-4">
            <span className={`w-8 text-center text-xl font-bold tabular-nums ${d.rank <= 3 ? 'text-link' : 'text-zinc-500'}`}>{d.rank}</span>
            <span className="flex flex-col text-sm">
              <span className="font-medium">
                {d.first_name ?? t('Livreur')} <span className="font-normal text-zinc-500">· {t(d.vehicle_type)}</span>
              </span>
              {d.rating_avg !== null && <Stars value={d.rating_avg} label={t('{n} sur 5', { n: d.rating_avg })} />}
              <span className="text-zinc-600 dark:text-zinc-400">
                {formatRating(d, t)} · {formatDeliveries({ role: 'livreur', deliveries_count: d.deliveries_count }, t)}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </>
  )
}

export default async function RankingPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <header>
        <h1 className="text-3xl font-bold">{t('Classement des livreurs')}</h1>
        <p className="text-sm text-zinc-500">{t('Par note des clients')}</p>
      </header>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <RankingContent />
      </Suspense>
    </main>
  )
}
