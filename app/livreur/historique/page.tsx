import type { Metadata } from 'next'
import { Suspense } from 'react'
import { HistoryList } from '@/components/history/HistoryList'
import { requireRole } from '@/lib/auth/require-role'
import { translator } from '@/lib/i18n/core'
import { getLocale, getT } from '@/lib/i18n/server'
import { formatDzd } from '@/lib/money'
import { getDriverHistory, totalEarned } from '@/lib/queries/history'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Historique · Wassalli' }

async function HistoryContent() {
  const profile = await requireRole('livreur', '/livreur/historique')
  const supabase = await createServerSupabase()
  const entries = await getDriverHistory(supabase, profile.id)
  const locale = await getLocale()
  const t = translator(locale)
  if (entries.length === 0) return <p className="text-zinc-600 dark:text-zinc-400">{t('Pas encore de course terminée.')}</p>
  const delivered = entries.filter((e) => e.status === 'delivered').length
  return (
    <>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t(delivered > 1 ? '{n} courses livrées' : '{n} course livrée', { n: delivered })} ·{' '}
        {t('{amount} gagnés', { amount: formatDzd(totalEarned(entries)) })}
        {entries.length >= 50 && ` ${t('(50 dernières courses)')}`}
      </p>
      <HistoryList entries={entries} hrefFor={(e) => `/livreur/course/${e.id}`} amount="driver" locale={locale} />
    </>
  )
}

export default async function DriverHistoryPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <h1 className="text-3xl font-bold">{t('Historique')}</h1>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <HistoryContent />
      </Suspense>
    </main>
  )
}
