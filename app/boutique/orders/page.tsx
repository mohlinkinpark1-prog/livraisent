import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { RefreshButton } from '@/components/shop/RefreshButton'
import { ConfirmPaymentButton } from '@/components/shop/ConfirmPaymentButton'
import { ShopOrderCard } from '@/components/shop/ShopOrderCard'
import { PointsCard } from '@/components/points/PointsCard'
import { requireRole } from '@/lib/auth/require-role'
import type { Due } from '@/lib/driver/cash'
import { formatDzd } from '@/lib/money'
import { onTrial } from '@/lib/points'
import { getMyShop } from '@/lib/queries/boutique'
import { getDues } from '@/lib/queries/cash'
import { getMyPoints } from '@/lib/queries/points'
import { getShopOrders, type ShopOrder } from '@/lib/queries/shop-orders'
import { getUserCards, type UserCard } from '@/lib/queries/user-cards'
import { createServerSupabase } from '@/lib/supabase/server'
import { getT } from '@/lib/i18n/server'

async function Group({ title, orders, empty, freeTrial }: { title: string; orders: ShopOrder[]; empty?: string; freeTrial: boolean }) {
  const t = await getT()
  if (orders.length === 0 && !empty) return null
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">
        {t(title)} <span className="text-zinc-500">({orders.length})</span>
      </h2>
      {orders.length === 0 ? (
        <p className="text-sm text-zinc-500">{t(empty ?? '')}</p>
      ) : (
        orders.map((o) => <ShopOrderCard key={o.id} order={o} freeTrial={freeTrial} />)
      )}
    </section>
  )
}

/** Argent des ventes encore chez les livreurs : la boutique confirme quand elle le reçoit. */
async function MoneyToReceive({ dues, drivers }: { dues: Due[]; drivers: Record<string, UserCard> }) {
  const t = await getT()
  if (dues.length === 0) return null
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t('Argent à recevoir')}</h2>
      <ul className="flex flex-col gap-3">
        {dues.map((d) => (
          <li key={d.driverId} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <span className="text-sm">
              <span className="block font-semibold">
                <bdi>{drivers[d.driverId]?.first_name ?? t('Livreur')}</bdi> · {formatDzd(d.amountDzd, t)}
              </span>
              <span className="text-zinc-500">
                {t(d.orderIds.length > 1 ? '{n} commandes' : '{n} commande', { n: d.orderIds.length })} ·{' '}
                {d.orderIds.map((id) => `${t('N°')} ${id.slice(0, 8)}`).join(', ')}
              </span>
            </span>
            <ConfirmPaymentButton orderIds={d.orderIds} amountDzd={d.amountDzd} />
          </li>
        ))}
      </ul>
    </section>
  )
}

async function OrdersContent() {
  const t = await getT()
  const profile = await requireRole('boutique', '/boutique/orders')
  const supabase = await createServerSupabase() // appelle io() : l'heure ci-dessous est lue à la requête
  const shop = await getMyShop(supabase, profile.id)
  if (!shop) notFound()
  const now = new Date()
  const [groups, points, dues] = await Promise.all([
    getShopOrders(supabase, shop.id, now),
    getMyPoints(supabase),
    getDues(supabase, { shopId: shop.id }),
  ])
  const drivers = await getUserCards(supabase, dues.map((d) => d.driverId))
  const freeTrial = points !== null && onTrial(points, now)

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl leading-tight font-bold text-balance">{t('Commandes')}</h1>
        <div className="flex items-center gap-3">
          <RefreshButton />
        </div>
      </header>
      {points && !points.canAccept && <PointsCard points={points} role="boutique" now={now} t={t} />}
      {!shop.is_open && (
        <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm">
          {t('Votre boutique est fermée : vous ne recevez pas de nouvelle commande.')}
        </p>
      )}
      <Group title="À accepter" freeTrial={freeTrial} orders={groups.toAccept} empty="Aucune commande en attente." />
      <Group title="En préparation" freeTrial={freeTrial} orders={groups.preparing} />
      <Group title="Prêtes ou en livraison" freeTrial={freeTrial} orders={groups.withDriver} />
      <MoneyToReceive dues={dues} drivers={drivers} />
      <Group title="Terminées aujourd’hui" freeTrial={freeTrial} orders={groups.done} />
    </>
  )
}

export default async function BoutiqueOrdersPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement des commandes…')}</p>}>
        <OrdersContent />
      </Suspense>
    </main>
  )
}
