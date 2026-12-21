import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { RefreshButton } from '@/components/shop/RefreshButton'
import { ShopOrderCard } from '@/components/shop/ShopOrderCard'
import { requireRole } from '@/lib/auth/require-role'
import { getMyShop } from '@/lib/queries/boutique'
import { getShopOrders, type ShopOrder } from '@/lib/queries/shop-orders'
import { createServerSupabase } from '@/lib/supabase/server'
import { getT } from '@/lib/i18n/server'

async function Group({ title, orders, empty }: { title: string; orders: ShopOrder[]; empty?: string }) {
  const t = await getT()
  if (orders.length === 0 && !empty) return null
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-medium">
        {t(title)} <span className="text-zinc-500">({orders.length})</span>
      </h2>
      {orders.length === 0 ? (
        <p className="text-sm text-zinc-500">{t(empty ?? '')}</p>
      ) : (
        orders.map((o) => <ShopOrderCard key={o.id} order={o} />)
      )}
    </section>
  )
}

async function OrdersContent() {
  const t = await getT()
  const profile = await requireRole('boutique', '/boutique/orders')
  const supabase = await createServerSupabase() // appelle io() : l'heure ci-dessous est lue à la requête
  const shop = await getMyShop(supabase, profile.id)
  if (!shop) notFound()
  const groups = await getShopOrders(supabase, shop.id, new Date())

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-bold">{t('Commandes')}</h1>
        <div className="flex items-center gap-3">
          <RefreshButton />
        </div>
      </header>
      {!shop.is_open && (
        <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm">
          {t('Votre boutique est fermée : vous ne recevez pas de nouvelle commande.')}
        </p>
      )}
      <Group title="À accepter" orders={groups.toAccept} empty="Aucune commande en attente." />
      <Group title="En préparation" orders={groups.preparing} />
      <Group title="Prêtes ou en livraison" orders={groups.withDriver} />
      <Group title="Terminées aujourd’hui" orders={groups.done} />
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
