import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { HistoryList } from '@/components/history/HistoryList'
import { requireRole } from '@/lib/auth/require-role'
import { getCustomerHistory } from '@/lib/queries/history'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Mes commandes · Wassalli' }

async function OrdersContent() {
  const profile = await requireRole('client', '/orders')
  const supabase = await createServerSupabase()
  const entries = await getCustomerHistory(supabase, profile.id)
  if (entries.length === 0) {
    return (
      <p className="text-zinc-600 dark:text-zinc-400">
        Pas encore de commande.{' '}
        <Link href="/" className="text-link underline">
          Voir les boutiques
        </Link>{' '}
        ou{' '}
        <Link href="/envoyer" className="text-link underline">
          envoyer un colis
        </Link>
        .
      </p>
    )
  }
  return <HistoryList entries={entries} hrefFor={(e) => `/orders/${e.id}`} amount="total" />
}

export default function OrdersPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-bold">Mes commandes</h1>
        <Link href="/classement" className="text-sm text-link underline">
          Classement des livreurs
        </Link>
      </header>
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <OrdersContent />
      </Suspense>
    </main>
  )
}
