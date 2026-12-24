import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { OpenToggle } from '@/components/shop/OpenToggle'
import { OpeningHoursForm } from '@/components/shop/OpeningHoursForm'
import { MaxDistanceForm } from '@/components/shop/MaxDistanceForm'
import { ShopDetailsForm } from '@/components/shop/ShopDetailsForm'
import { requireRole } from '@/lib/auth/require-role'
import { getMyShop } from '@/lib/queries/boutique'
import { createServerSupabase } from '@/lib/supabase/server'
import { getT } from '@/lib/i18n/server'

async function SettingsContent() {
  const t = await getT()
  const profile = await requireRole('boutique', '/boutique/settings')
  const supabase = await createServerSupabase()
  const shop = await getMyShop(supabase, profile.id)
  if (!shop) notFound()

  return (
    <>
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl leading-tight font-bold text-balance">{t('Réglages de la boutique')}</h1>
      </header>
      {shop.is_active && <OpenToggle isOpen={shop.is_open} />}
      <OpeningHoursForm initial={shop.opening_hours ?? null} />
      <MaxDistanceForm initial={shop.max_distance_km ?? null} />
      <ShopDetailsForm shop={shop} />
    </>
  )
}

export default async function BoutiqueSettingsPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <SettingsContent />
      </Suspense>
    </main>
  )
}
