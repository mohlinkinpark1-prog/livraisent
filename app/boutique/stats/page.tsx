import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { requireRole } from '@/lib/auth/require-role'
import { dateLocale, translator } from '@/lib/i18n/core'
import { getLocale, getT, pageTitle } from '@/lib/i18n/server'
import { formatDzd } from '@/lib/money'
import { getMyShop } from '@/lib/queries/boutique'
import { getShopStats } from '@/lib/queries/shop-orders'
import { createServerSupabase } from '@/lib/supabase/server'

export const generateMetadata = pageTitle('Statistiques')

function Tile({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="card p-4">
      <p className="text-2xl leading-tight font-extrabold tabular-nums">{value}</p>
      <p className="text-sm text-zinc-500">{label}</p>
    </div>
  )
}

async function StatsContent() {
  const profile = await requireRole('boutique', '/boutique/stats')
  const supabase = await createServerSupabase() // appelle io() : l'heure ci-dessous est lue à la requête
  const shop = await getMyShop(supabase, profile.id)
  if (!shop) redirect('/boutique')
  const stats = await getShopStats(supabase, shop.id, new Date())
  const locale = await getLocale()
  const t = translator(locale)
  const weekday = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(locale), { weekday: 'short', timeZone: 'Africa/Algiers' })
  const max = Math.max(1, ...stats.days.map((d) => d.salesDzd))

  return (
    <>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile value={formatDzd(stats.today.salesDzd, t)} label={t('ventes aujourd’hui')} />
        <Tile value={stats.today.orders} label={t('commandes livrées aujourd’hui')} />
        <Tile value={formatDzd(stats.month.salesDzd, t)} label={t('ventes sur 30 jours')} />
        <Tile value={formatDzd(stats.month.averageDzd, t)} label={t('panier moyen')} />
      </section>

      <Link href="/boutique/releve" className="btn-ghost self-start">
        {t('Relevé du mois')}
      </Link>

      <section className="card flex flex-col gap-3 p-4">
        <h2 className="text-lg font-bold">{t('7 derniers jours')}</h2>
        <ul className="flex flex-col gap-2">
          {stats.days.map((d, i) => (
            <li key={d.start} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 text-sm">
              <span className={i === 6 ? 'font-semibold' : 'text-zinc-500'}>{i === 6 ? t('Aujourd’hui') : weekday(d.start)}</span>
              <span className="h-3 overflow-hidden rounded-full bg-brand-soft" aria-hidden>
                <span className="block h-full rounded-full bg-link" style={{ width: `${(d.salesDzd / max) * 100}%` }} />
              </span>
              <span className="text-end tabular-nums">
                {formatDzd(d.salesDzd, t)}
                <span className="text-zinc-500"> · {d.orders}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card flex flex-col gap-2 p-4">
        <h2 className="text-lg font-bold">{t('Produits les plus vendus (30 jours)')}</h2>
        {stats.topProducts.length === 0 ? (
          <p className="text-sm text-zinc-500">{t('Pas encore de vente livrée.')}</p>
        ) : (
          <ol className="divide-y divide-black/5 dark:divide-white/10">
            {stats.topProducts.map((p, i) => (
              <li key={p.name} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <span className="me-2 text-zinc-500 tabular-nums">{i + 1}.</span>
                  {p.name}
                </span>
                <span className="text-end tabular-nums">
                  {t('{n} vendus', { n: p.quantity })} · {formatDzd(p.salesDzd, t)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <p className="text-sm text-zinc-500">
        {t('30 jours : {orders} commandes livrées, {cancelled} annulées.', { orders: stats.month.orders, cancelled: stats.month.cancelled })}{' '}
        {t('Ventes = votre part, hors livraison.')}
      </p>
    </>
  )
}

export default async function ShopStatsPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <h1 className="text-3xl leading-tight font-bold text-balance">{t('Statistiques')}</h1>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <StatsContent />
      </Suspense>
    </main>
  )
}
