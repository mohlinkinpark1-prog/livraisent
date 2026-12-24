import type { Metadata } from 'next'
import { LogOut } from 'lucide-react'
import Link from 'next/link'
import { Suspense, type ReactNode } from 'react'
import { SignOutForm } from '@/components/auth/SignOutForm'
import { AddressList } from '@/components/account/AddressList'
import { DeleteAccount } from '@/components/account/DeleteAccount'
import { PasswordForm } from '@/components/account/PasswordForm'
import { ProfileForm } from '@/components/account/ProfileForm'
import { ReferralCard } from '@/components/account/ReferralCard'
import { VehicleForm } from '@/components/account/VehicleForm'
import { BackLink } from '@/components/layout/BackLink'
import { requireRole } from '@/lib/auth/require-role'
import { homeFor } from '@/lib/auth/roles'
import { getT } from '@/lib/i18n/server'
import { getMyDriver } from '@/lib/queries/driver'
import { getSavedAddresses } from '@/lib/queries/addresses'
import { getMyReferral, getMyRewards } from '@/lib/queries/referral'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Mon compte · Wassalli' }

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card flex flex-col gap-3 p-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

async function AccountContent() {
  const t = await getT()
  const profile = await requireRole(['client', 'boutique', 'livreur', 'admin'], '/compte')
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getClaims()
  const email = data?.claims?.email
  const driver = profile.role === 'livreur' ? await getMyDriver(supabase, profile.id) : null
  const [referral, rewards] = profile.role === 'client' ? await Promise.all([getMyReferral(supabase), getMyRewards(supabase)]) : [null, []]
  const addresses = (await getSavedAddresses(supabase)) ?? []

  return (
    <>
      <BackLink href={homeFor(profile.role)} label={t('Retour')} />
      <h1 className="text-3xl font-bold">{t('Mon compte')}</h1>
      <Section title={t('Mes informations')}>
        {email && (
          <p className="text-sm text-zinc-500">
            {t('Email')} : <bdi dir="ltr">{email}</bdi>
          </p>
        )}
        <ProfileForm fullName={profile.full_name} phone={profile.phone} />
      </Section>
      {referral && (
        <Section title={t('Parrainer un ami')}>
          <ReferralCard referral={referral} rewards={rewards} t={t} />
        </Section>
      )}
      {addresses.length > 0 && (
        <Section title={t('Mes adresses')}>
          <AddressList addresses={addresses} />
        </Section>
      )}
      {driver?.is_active && (
        <Section title={t('Mon véhicule')}>
          <VehicleForm vehicle={driver.vehicle_type} plate={driver.plate_number} />
        </Section>
      )}
      {profile.role === 'boutique' && (
        <Section title={t('Ma boutique')}>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('Nom, adresse, téléphone et horaires vus par les clients.')}</p>
          <Link href="/boutique/settings" className="btn-ghost self-start">
            {t('Réglages de la boutique')}
          </Link>
        </Section>
      )}
      {email && (
        <Section title={t('Mot de passe')}>
          <PasswordForm />
        </Section>
      )}
      <SignOutForm>
        <button type="submit" className="btn-ghost w-full">
          <LogOut aria-hidden className="h-5 w-5" />
          {t('Déconnexion')}
        </button>
      </SignOutForm>
      {profile.role !== 'admin' && (
        <Section title={t('Supprimer mon compte')}>
          <DeleteAccount />
        </Section>
      )}
    </>
  )
}

export default async function AccountPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <AccountContent />
      </Suspense>
    </main>
  )
}
