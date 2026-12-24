import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { BackLink } from '@/components/layout/BackLink'
import { PrintButton } from '@/components/shop/PrintButton'
import { StatementDownload } from '@/components/shop/StatementDownload'
import { requireRole } from '@/lib/auth/require-role'
import { dateLocale, translator } from '@/lib/i18n/core'
import { getLocale, getT } from '@/lib/i18n/server'
import { formatDzd } from '@/lib/money'
import { getMyShop } from '@/lib/queries/boutique'
import { getStatementOrders } from '@/lib/queries/statement'
import { currentMonth, itemsLabel, parseMonth, shiftMonth, summarize } from '@/lib/shop/statement'
import { createServerSupabase } from '@/lib/supabase/server'
import { orderRef } from '@/lib/whatsapp'

export const metadata: Metadata = { title: 'Relevé du mois · Wassalli' }

type Props = { searchParams: Promise<{ mois?: string | string[] }> }

async function StatementContent({ searchParams }: Props) {
  const [params, profile] = await Promise.all([searchParams, requireRole('boutique', '/boutique/releve')])
  const supabase = await createServerSupabase() // appelle io() : l'heure ci-dessous est lue à la requête
  const shop = await getMyShop(supabase, profile.id)
  if (!shop) redirect('/boutique')
  const now = new Date()
  const month = parseMonth(Array.isArray(params.mois) ? params.mois[0] : params.mois, now)
  const orders = await getStatementOrders(supabase, shop.id, month)
  const total = summarize(orders)
  const locale = await getLocale()
  const t = translator(locale)
  const monthName = new Date(`${month}-15T12:00:00Z`).toLocaleDateString(dateLocale(locale), { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const day = (iso: string) => new Date(iso).toLocaleString(dateLocale(locale), { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Algiers' })
  const paid = (at: string | null) => t(at ? 'Reçu' : 'Chez le livreur')
  const totals: Array<[string, number]> = [
    [t('Ventes'), total.salesDzd],
    [t('Argent reçu'), total.receivedDzd],
    [t('Encore chez les livreurs'), total.dueDzd],
  ]
  const rows = [
    [shop.name, monthName],
    [],
    [t('Livrée le'), t('Commande'), t('Produits'), t('Montant (DA)'), t('Argent')],
    ...orders.map((o) => [day(o.delivered_at), orderRef(o.id), itemsLabel(o), o.shop_amount_dzd, paid(o.shop_paid_at)]),
    [],
    ...totals.map(([label, amount]) => ['', '', label, amount]),
  ]

  return (
    <>
      <header>
        <h1 className="text-3xl font-bold">{t('Relevé du mois')}</h1>
        <p className="text-zinc-500">
          <bdi>{shop.name}</bdi> · {monthName}
        </p>
      </header>
      <nav aria-label={t('Mois')} className="flex flex-wrap gap-2 print:hidden">
        <Link href={`/boutique/releve?mois=${shiftMonth(month, -1)}`} className="btn-ghost">
          {t('Mois précédent')}
        </Link>
        {month < currentMonth(now) && (
          <Link href={`/boutique/releve?mois=${shiftMonth(month, 1)}`} className="btn-ghost">
            {t('Mois suivant')}
          </Link>
        )}
      </nav>
      <dl className="card grid gap-2 p-4 sm:grid-cols-3">
        {totals.map(([label, amount]) => (
          <div key={label}>
            <dt className="text-sm text-zinc-500">{label}</dt>
            <dd className="text-xl font-semibold tabular-nums">{formatDzd(amount)}</dd>
          </div>
        ))}
      </dl>
      {orders.length === 0 ? (
        <p className="text-zinc-500">{t('Aucune commande livrée ce mois-ci.')}</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 print:hidden">
            <StatementDownload rows={rows} fileName={`wassalli-${month}.xlsx`} />
            <PrintButton />
          </div>
          <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">
            {orders.map((o) => (
              <li key={o.id} className="flex items-start justify-between gap-3 p-4 text-sm break-inside-avoid">
                <div className="min-w-0">
                  <p className="font-medium">{itemsLabel(o)}</p>
                  <p className="text-zinc-500">
                    {day(o.delivered_at)} · <bdi dir="ltr">{orderRef(o.id)}</bdi>
                  </p>
                </div>
                <div className="shrink-0 text-end">
                  <p className="font-semibold tabular-nums">{formatDzd(o.shop_amount_dzd)}</p>
                  <p className="text-zinc-500">{paid(o.shop_paid_at)}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="text-sm text-zinc-500">{t('Ventes = votre part, hors livraison.')}</p>
    </>
  )
}

export default async function StatementPage(props: Props) {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6 print:p-0">
      <div className="print:hidden">
        <BackLink href="/boutique/stats" label={t('Statistiques')} />
      </div>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <StatementContent {...props} />
      </Suspense>
    </main>
  )
}
