import type { Metadata } from 'next'
import { Suspense } from 'react'
import { HistoryList } from '@/components/history/HistoryList'
import { requireRole } from '@/lib/auth/require-role'
import { formatDzd } from '@/lib/money'
import { getDriverHistory, totalEarned } from '@/lib/queries/history'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Historique · Wassalli' }

async function HistoryContent() {
  const profile = await requireRole('livreur', '/livreur/historique')
  const supabase = await createServerSupabase()
  const entries = await getDriverHistory(supabase, profile.id)
  if (entries.length === 0) return <p className="text-zinc-600 dark:text-zinc-400">Pas encore de course terminée.</p>
  const delivered = entries.filter((e) => e.status === 'delivered').length
  return (
    <>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {delivered} course{delivered > 1 ? 's' : ''} livrée{delivered > 1 ? 's' : ''} · {formatDzd(totalEarned(entries))} gagnés
        {entries.length >= 50 && ' (50 dernières courses)'}
      </p>
      <HistoryList entries={entries} hrefFor={(e) => `/livreur/course/${e.id}`} amount="driver" />
    </>
  )
}

export default function DriverHistoryPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <h1 className="text-3xl font-bold">Historique</h1>
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <HistoryContent />
      </Suspense>
    </main>
  )
}
