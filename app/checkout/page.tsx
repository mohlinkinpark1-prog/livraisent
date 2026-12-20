import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CheckoutForm } from '@/components/checkout/CheckoutForm'
import { getDeliveryFeeDzd } from '@/lib/queries/settings'

export const metadata: Metadata = { title: 'Commander · Livraisent' }

async function Checkout() {
  const fee = await getDeliveryFeeDzd()
  return <CheckoutForm deliveryFeeDzd={fee} />
}

export default function CheckoutPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 sm:p-8">
      <h1 className="text-2xl font-semibold">Commander</h1>
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <Checkout />
      </Suspense>
    </main>
  )
}
