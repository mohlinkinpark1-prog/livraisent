import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CheckoutForm } from '@/components/checkout/CheckoutForm'
import { getDeliveryFeeRange } from '@/lib/queries/settings'

export const metadata: Metadata = { title: 'Commander · Wassalli' }

async function Checkout() {
  const range = await getDeliveryFeeRange()
  return <CheckoutForm feeRange={range} />
}

export default function CheckoutPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <h1 className="text-3xl font-bold">Commander</h1>
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <Checkout />
      </Suspense>
    </main>
  )
}
