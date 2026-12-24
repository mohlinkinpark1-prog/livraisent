import { Suspense } from 'react'
import Link from 'next/link'
import { AccountToggle, CancelOrderForm, DriverReviewActions, PricingForm, ResolveReportForm, UnlockCodeButton } from '@/components/admin/AdminActions'
import { REPORT_LABELS, type ReportCategory } from '@/lib/reports/categories'
import { OrderStatusBadge } from '@/components/orders/OrderStatusBadge'
import { ConfirmClientButton } from '@/components/orders/ConfirmClient'
import { secondaryButton } from '@/components/shop/boutique-ui'
import { ConfirmPaymentButton } from '@/components/shop/ConfirmPaymentButton'
import { RefreshButton } from '@/components/shop/RefreshButton'
import { requireRole } from '@/lib/auth/require-role'
import { getAdminDrivers, getAdminOpenOrders, getAdminShops, getOpenReports, getPendingDriverReviews, getPricing, unconfirmedClients } from '@/lib/queries/admin'
import { DOCUMENT_LABELS } from '@/lib/driver/documents'
import { orderRef } from '@/lib/whatsapp'
import { formatDzd } from '@/lib/money'
import { totalDue } from '@/lib/driver/cash'
import { getDues } from '@/lib/queries/cash'
import { createServerSupabase } from '@/lib/supabase/server'
import { FR_DATE_LOCALE } from '@/lib/i18n/core'

function when(iso: string | null): string {
  if (!iso) return 'jamais'
  return new Date(iso).toLocaleString(FR_DATE_LOCALE, { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Algiers' })
}

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">
        {title}
        {count !== undefined && <span className="ml-2 text-base font-normal text-zinc-500">({count})</span>}
      </h2>
      {children}
    </section>
  )
}

const VERIFICATION_LABELS: Record<string, string> = {
  none: 'documents non envoyés',
  pending: 'à vérifier',
  rejected: 'documents refusés',
}

function Inactive() {
  return <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">désactivé</span>
}

function EditAccountLink({ id }: { id: string }) {
  return (
    <Link href={`/admin/comptes/${id}`} className={secondaryButton}>
      Modifier
    </Link>
  )
}

async function AdminHome() {
  await requireRole('admin', '/admin')
  const supabase = await createServerSupabase()
  const [orders, shops, drivers, pricing, reviews, reports, dues] = await Promise.all([
    getAdminOpenOrders(supabase),
    getAdminShops(supabase),
    getAdminDrivers(supabase),
    getPricing(supabase),
    getPendingDriverReviews(supabase),
    getOpenReports(supabase),
    getDues(supabase),
  ])
  const driverNames = new Map(drivers.map((d) => [d.id, d.profile?.full_name]))
  const toConfirm = unconfirmedClients(orders)
  const onlineDrivers = drivers.filter((d) => d.is_online && d.is_active).length
  const openShops = shops.filter((s) => s.is_open && s.is_active).length

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl leading-tight font-bold text-balance">Administration</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/promos" className="chip">
            Codes promo
          </Link>
          <Link href="/admin/journal" className="chip">
            Journal
          </Link>
          <RefreshButton />
        </div>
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

      {toConfirm.length > 0 && (
        <Section title="Clients à confirmer" count={toConfirm.length}>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Confirmez seulement si le message WhatsApp reçu vient du même numéro que celui affiché ici.
          </p>
          <ul className="flex flex-col gap-3">
            {toConfirm.map((list) => (
              <li key={list[0].customer_id} className="card flex flex-col gap-2 p-4 text-sm">
                <p>
                  <bdi className="font-medium">{list[0].customer?.full_name || 'Invité'}</bdi> ·{' '}
                  <bdi dir="ltr" className="text-lg font-semibold tabular-nums">{list[0].customer?.phone ?? 'sans téléphone'}</bdi>
                </p>
                <ul className="text-zinc-600 dark:text-zinc-400">
                  {list.map((o) => (
                    <li key={o.id}>
                      Commande n° {orderRef(o.id)} · {formatDzd(o.total_dzd)} · {when(o.created_at)}
                    </li>
                  ))}
                </ul>
                <ConfirmClientButton
                  orderId={list[0].id}
                  label="Message reçu de ce numéro, confirmer"
                  question={`Le message WhatsApp vient bien du ${list[0].customer?.phone ?? 'numéro affiché'} ?`}
                />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {reports.length > 0 && (
        <Section title="Signalements à traiter" count={reports.length}>
          <ul className="flex flex-col gap-3">
            {reports.map((r) => (
              <li key={r.id} className="card flex flex-col gap-2 p-4 text-sm">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800 dark:bg-red-950 dark:text-red-200">
                    {REPORT_LABELS[r.category as ReportCategory] ?? r.category}
                  </span>
                  <span className="font-medium">{r.reporter?.full_name || 'Utilisateur'}</span>
                  <span className="text-zinc-500">({r.reporter?.role ?? '?'}) · {when(r.created_at)}</span>
                  {r.order_id && (
                    <Link href={`/orders/${r.order_id}`} className="text-link underline">
                      commande {r.order_id.slice(0, 8)}
                    </Link>
                  )}
                </p>
                <p className="whitespace-pre-wrap">{r.message}</p>
                <ResolveReportForm reportId={r.id} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {reviews.length > 0 && (
        <Section title="Livreurs à vérifier" count={reviews.length}>
          <ul className="flex flex-col gap-3">
            {reviews.map((r) => (
              <li key={r.id} className="card flex flex-col gap-3 p-4 text-sm">
                <div>
                  <p className="font-medium">{r.profile?.full_name || 'Livreur'}</p>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    {r.vehicle_type}
                    {r.plate_number && ` · plaque ${r.plate_number}`} · {r.profile?.phone ?? 'sans téléphone'} · envoyé le{' '}
                    {when(r.documents_submitted_at)}
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {r.documents.map((d) => (
                    <figure key={d.type} className="flex flex-col gap-1">
                      {d.url ? (
                        <a href={d.url} target="_blank" rel="noopener noreferrer" title="Ouvrir en grand">
                          {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire, pas d'optimisation */}
                          <img src={d.url} alt={DOCUMENT_LABELS[d.type].title} className="h-40 w-full rounded-lg object-cover" />
                        </a>
                      ) : (
                        <p className="flex h-40 items-center justify-center rounded-lg bg-zinc-100 text-zinc-500 dark:bg-zinc-900">Document manquant</p>
                      )}
                      <figcaption className="text-zinc-500">{DOCUMENT_LABELS[d.type].title}</figcaption>
                    </figure>
                  ))}
                </div>
                <DriverReviewActions driverId={r.id} name={r.profile?.full_name || 'le livreur'} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Commandes en cours" count={orders.length}>
        {orders.length === 0 ? (
          <p className="text-zinc-500">Aucune commande en cours.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {orders.map((o) => (
              <li key={o.id} className="card flex flex-col gap-2 p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    <bdi>{o.shop?.name ?? 'Livraison libre'}</bdi> · <span className="tabular-nums">{formatDzd(o.total_dzd)}</span>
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
                  <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-100 px-3 py-2 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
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

      {dues.length > 0 && (
        <Section title="Argent à remettre aux boutiques" count={dues.length}>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {formatDzd(totalDue(dues))} encore chez les livreurs. La boutique confirme elle-même ; faites-le à sa place seulement si elle vous l’a dit.
          </p>
          <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">
            {dues.map((d) => (
              <li key={`${d.driverId}${d.shopId}`} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                <div>
                  <p className="font-medium">
                    <bdi>{driverNames.get(d.driverId) || 'Livreur'}</bdi> doit {formatDzd(d.amountDzd)} à <bdi>{d.shopName ?? 'la boutique'}</bdi>
                  </p>
                  <p className="text-zinc-500">
                    {d.orderIds.length} commande{d.orderIds.length > 1 && 's'}, depuis le {when(d.since)}
                  </p>
                </div>
                <ConfirmPaymentButton orderIds={d.orderIds} amountDzd={d.amountDzd} label="Argent remis" />
              </li>
            ))}
          </ul>
        </Section>
      )}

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
                <div className="flex flex-wrap items-start gap-2">
                  <EditAccountLink id={s.owner_id} />
                  <AccountToggle profileId={s.owner_id} active={s.is_active} label={`la boutique ${s.name}`} />
                </div>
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
                    {d.profile?.full_name || 'Livreur'} {!d.is_active && <Inactive />}{' '}
                    {d.verification_status !== 'approved' && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                        {VERIFICATION_LABELS[d.verification_status] ?? 'non vérifié'}
                      </span>
                    )}
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    {d.vehicle_type} · {d.profile?.phone ?? 'sans téléphone'} · {d.is_online ? 'en ligne' : 'hors ligne'} · vu{' '}
                    {when(d.last_seen_at)}
                  </p>
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  <EditAccountLink id={d.id} />
                  <AccountToggle profileId={d.id} active={d.is_active} label={`le livreur ${d.profile?.full_name ?? ''}`} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Prix de livraison">
        <div className="card p-4">
          <PricingForm initial={pricing} />
        </div>
      </Section>
    </>
  )
}

export default function AdminPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <AdminHome />
      </Suspense>
    </main>
  )
}
