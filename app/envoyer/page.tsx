import type { Metadata } from 'next'
import { Suspense } from 'react'
import { ErrandForm } from '@/components/errand/ErrandForm'
import { getSavedAddresses } from '@/lib/queries/addresses'
import { getMyRewards } from '@/lib/queries/referral'
import { getDeliveryFeeRange } from '@/lib/queries/settings'
import { getT } from '@/lib/i18n/server'
import { createServerSupabase } from '@/lib/supabase/server'

/** Numéro du client, pour préremplir le téléphone au départ (il envoie souvent de chez lui). */
async function myPhone(): Promise<string> {
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) return ''
  const { data: profile } = await supabase.from('profiles').select('phone').eq('id', userId).maybeSingle<{ phone: string | null }>()
  return profile?.phone ?? ''
}

/** Plafond d'achats du client (0 pour un invité) ; en cas d'erreur, la base tranche à l'envoi. */
async function myPurchaseLimit(): Promise<number | undefined> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.rpc('my_purchase_limit')
  return error || typeof data !== 'number' ? undefined : data
}

export const metadata: Metadata = { title: 'Envoyer un colis · Wassalli' }

async function Errand() {
  const [range, phone, purchaseLimit, rewards, addresses] = await Promise.all([
    getDeliveryFeeRange(),
    myPhone(),
    myPurchaseLimit(),
    createServerSupabase().then(getMyRewards),
    createServerSupabase().then(getSavedAddresses),
  ])
  return <ErrandForm feeRange={range} myPhone={phone} purchaseLimitDzd={purchaseLimit} rewards={rewards} savedAddresses={addresses} />
}

export default async function EnvoyerPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">{t('Envoyer un colis')}</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          {t('Indiquez où prendre le colis et où le livrer.')}
        </p>
      </header>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <Errand />
      </Suspense>
    </main>
  )
}
