import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { z } from 'zod'
import { DeleteAccount } from '@/components/account/DeleteAccount'
import { ProfileForm } from '@/components/account/ProfileForm'
import { VehicleForm } from '@/components/account/VehicleForm'
import { AccountToggle } from '@/components/admin/AdminActions'
import { BackLink } from '@/components/layout/BackLink'
import { ShopDetailsForm } from '@/components/shop/ShopDetailsForm'
import { requireRole } from '@/lib/auth/require-role'
import { ROLE_NAMES } from '@/lib/auth/roles'
import { FR_DATE_LOCALE } from '@/lib/i18n/core'
import { getAdminAccount } from '@/lib/queries/admin'
import { getMyShop } from '@/lib/queries/boutique'
import { getMyDriver } from '@/lib/queries/driver'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Compte · Wassalli' }

type Props = { params: Promise<{ accountId: string }> }

async function Account({ params }: Props) {
  const { accountId } = await params
  if (!z.uuid().safeParse(accountId).success) notFound()
  await requireRole('admin', `/admin/comptes/${accountId}`)
  const supabase = await createServerSupabase()
  const account = await getAdminAccount(supabase, accountId)
  if (!account) notFound()
  const [shop, driver] = await Promise.all([
    account.role === 'boutique' ? getMyShop(supabase, account.id) : null,
    account.role === 'livreur' ? getMyDriver(supabase, account.id) : null,
  ])

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl leading-tight font-bold text-balance">
          <bdi>{account.full_name || 'Sans nom'}</bdi>
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {account.is_guest ? 'Invité (sans compte)' : ROLE_NAMES[account.role]}
          {account.email && ` · ${account.email}`} · inscrit le{' '}
          {new Date(account.created_at).toLocaleDateString(FR_DATE_LOCALE, { timeZone: 'Africa/Algiers' })}
        </p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {account.orders_count} commande{account.orders_count > 1 && 's'}, dont {account.open_orders} en cours
          {account.phone_confirmed && ' · numéro confirmé par WhatsApp'}
        </p>
      </header>

      <section className="card flex flex-col gap-3 p-4">
        <h2 className="text-lg font-bold">Personne</h2>
        <ProfileForm fullName={account.full_name} phone={account.phone} accountId={account.id} />
      </section>

      {driver && (
        <section className="card flex flex-col gap-3 p-4">
          <h2 className="text-lg font-bold">Véhicule</h2>
          <VehicleForm vehicle={driver.vehicle_type} plate={driver.plate_number} accountId={account.id} />
        </section>
      )}

      {shop && (
        <section className="card flex flex-col gap-3 p-4">
          <h2 className="text-lg font-bold">Boutique</h2>
          <ShopDetailsForm shop={shop} adminOwnerId={account.id} />
        </section>
      )}

      {account.role !== 'admin' && (
        <section className="card flex flex-col items-start gap-3 p-4">
          <h2 className="text-lg font-bold">{account.is_active ? 'Bloquer ou supprimer' : 'Compte bloqué'}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Un compte désactivé ne peut plus rien faire, mais vous pouvez le réactiver. Une suppression est définitive.
          </p>
          <AccountToggle profileId={account.id} active={account.is_active} label={account.full_name || 'ce compte'} />
          <DeleteAccount accountId={account.id} />
        </section>
      )}
    </>
  )
}

export default function AccountPage({ params }: Props) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <BackLink href="/admin/comptes" label="Tous les comptes" />
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <Account params={params} />
      </Suspense>
    </main>
  )
}
