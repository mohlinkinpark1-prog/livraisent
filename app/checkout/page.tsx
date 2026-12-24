import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CheckoutForm } from '@/components/checkout/CheckoutForm'
import { getSavedAddresses } from '@/lib/queries/addresses'
import { getMyRewards } from '@/lib/queries/referral'
import { getDeliveryFeeRange } from '@/lib/queries/settings'
import { getT } from '@/lib/i18n/server'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Commander · Wassalli' }

async function Checkout() {
  const supabase = await createServerSupabase()
  const [range, rewards, addresses] = await Promise.all([getDeliveryFeeRange(), getMyRewards(supabase), getSavedAddresses(supabase)])
  return <CheckoutForm feeRange={range} rewards={rewards} savedAddresses={addresses} />
}

export default async function CheckoutPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <h1 className="text-3xl font-bold">{t('Commander')}</h1>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <Checkout />
      </Suspense>
    </main>
  )
}
