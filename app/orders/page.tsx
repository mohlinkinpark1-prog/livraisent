import Link from 'next/link'
import { Suspense } from 'react'
import { RecurringList } from '@/components/orders/RecurringList'
import { HistoryList } from '@/components/history/HistoryList'
import { requireRole } from '@/lib/auth/require-role'
import { getRecurringOrders } from '@/lib/queries/recurring'
import { getCustomerHistory } from '@/lib/queries/history'
import { createServerSupabase } from '@/lib/supabase/server'
import { translator } from '@/lib/i18n/core'
import { getLocale, getT, pageTitle } from '@/lib/i18n/server'

export const generateMetadata = pageTitle('Mes commandes')

async function OrdersContent() {
  const profile = await requireRole('client', '/orders')
  const supabase = await createServerSupabase()
  const [entries, recurring] = await Promise.all([getCustomerHistory(supabase, profile.id), getRecurringOrders(supabase)])
  const locale = await getLocale()
  const t = translator(locale)
  if (entries.length === 0) {
    return (
      <p className="card p-5 text-center">
        {t('Pas encore de commande.')}{' '}
        <Link href="/" className="text-link underline">
          {t('Voir les boutiques')}
        </Link>{' '}
        {t('ou')}{' '}
        <Link href="/envoyer" className="text-link underline">
          {t('envoyer un colis')}
        </Link>
        .
      </p>
    )
  }
  return (
    <>
      {recurring.length > 0 && <RecurringList orders={recurring} />}
      <HistoryList entries={entries} hrefFor={(e) => `/orders/${e.id}`} amount="total" locale={locale} />
    </>
  )
}

export default async function OrdersPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <h1 className="text-3xl leading-tight font-bold text-balance">{t('Mes commandes')}</h1>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <OrdersContent />
      </Suspense>
    </main>
  )
}
