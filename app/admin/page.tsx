import { Suspense } from 'react'
import { AccountToggle, CancelOrderForm, PricingForm, UnlockCodeButton } from '@/components/admin/AdminActions'
import { OrderStatusBadge } from '@/components/orders/OrderStatusBadge'
import { RefreshButton } from '@/components/shop/RefreshButton'
import { requireRole } from '@/lib/auth/require-role'
import { getAdminDrivers, getAdminOpenOrders, getAdminShops, getPricing } from '@/lib/queries/admin'
import { formatDzd } from '@/lib/money'
import { createServerSupabase } from '@/lib/supabase/server'

function when(iso: string | null): string {
  if (!iso) return 'jamais'
  return new Date(iso).toLocaleString('fr-DZ', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Algiers' })
}

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">
        {title}
        {count !== undefined && <span className="ml-2 text-base font-normal text-zinc-500">({count})</span>}
      </h2>
      {children}
    </section>
  )
}

function Inactive() {
  return <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">désactivé</span>
}

async function AdminHome() {
  await requireRole('admin', '/admin')
  const supabase = await createServerSupabase()
  const [orders, shops, drivers, pricing] = await Promise.all([
    getAdminOpenOrders(supabase),
    getAdminShops(supabase),
    getAdminDrivers(supabase),
    getPricing(supabase),
  ])
  const onlineDrivers = drivers.filter((d) => d.is_online && d.is_active).length
  const openShops = shops.filter((s) => s.is_open && s.is_active).length

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-bold">Administration</h1>
        <RefreshButton />
      </header>

      <dl className="grid grid-cols-3 gap-3 text-center">
        <div className="card p-4">
          <dt className="text-sm text-zinc-500">Commandes en cours</dt>
          <dd className="text-3xl font-bold tabular-nums">{orders.length}</dd>
        </div>
        <div className="card p-4">
          <dt className="text-sm text-zinc-500">Boutiques ouvertes</dt>
          <dd className="text-3xl font-bold tabular-nums">{openShops}</dd>
        </div>
        <div className="card p-4">
          <dt className="text-sm text-zinc-500">Livreurs en ligne</dt>
          <dd className="text-3xl font-bold tabular-nums">{onlineDrivers}</dd>
        </div>
      </dl>

      <Section title="Commandes en cours" count={orders.length}>
        {orders.length === 0 ? (
          <p className="text-zinc-500">Aucune commande en cours.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {orders.map((o) => (
              <li key={o.id} className="card flex flex-col gap-2 p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    {o.shop?.name ?? 'Livraison libre'} · <span className="tabular-nums">{formatDzd(o.total_dzd)}</span>
                    <span className="text-zinc-500"> (livraison {formatDzd(o.delivery_fee_dzd)})</span>
                  </span>
                  <OrderStatusBadge status={o.status} kind={o.shop ? 'shop' : 'errand'} />
                </div>
                <p className="text-zinc-600 dark:text-zinc-400">
                  Client : {o.customer?.full_name || 'invité'}
                  {o.customer?.phone && ` (${o.customer.phone})`} · Livreur : {o.driver?.full_name || 'aucun'}
                  {o.driver?.phone && ` (${o.driver.phone})`}
                </p>
                <p className="text-zinc-600 dark:text-zinc-400">
                  {o.delivery_address} · passée le {when(o.created_at)}
                </p>
                {o.code?.locked_at && (
                  <div className="flex flex-wrap items-center gap-3 rounded-lg bg-amber-100 px-3 py-2 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                    <span>Code de livraison bloqué après {o.code.failed_attempts} essais ratés.</span>
                    <UnlockCodeButton orderId={o.id} />
                  </div>
                )}
                <CancelOrderForm orderId={o.id} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Boutiques" count={shops.length}>
        {shops.length === 0 ? (
          <p className="text-zinc-500">Aucune boutique.</p>
        ) : (
          <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">
            {shops.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                <div>
                  <p className="font-medium">
                    {s.name} {!s.is_active && <Inactive />}
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    {s.owner?.full_name} · {s.phone ?? 'sans téléphone'} · {s.is_open ? 'ouverte' : 'fermée'}
                  </p>
                  <p className="text-zinc-500">{s.address}</p>
                </div>
                <AccountToggle profileId={s.owner_id} active={s.is_active} label={`la boutique ${s.name}`} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Livreurs" count={drivers.length}>
        {drivers.length === 0 ? (
          <p className="text-zinc-500">Aucun livreur.</p>
        ) : (
          <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">
            {drivers.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                <div>
                  <p className="font-medium">
                    {d.profile?.full_name || 'Livreur'} {!d.is_active && <Inactive />}
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    {d.vehicle_type} · {d.profile?.phone ?? 'sans téléphone'} · {d.is_online ? 'en ligne' : 'hors ligne'} · vu{' '}
                    {when(d.last_seen_at)}
                  </p>
                </div>
                <AccountToggle profileId={d.id} active={d.is_active} label={`le livreur ${d.profile?.full_name ?? ''}`} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Prix et commission">
        <div className="card p-4">
          <PricingForm initial={pricing} />
        </div>
      </Section>
    </>
  )
}

export default function AdminPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <AdminHome />
      </Suspense>
    </main>
  )
}
