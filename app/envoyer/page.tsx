import type { Metadata } from 'next'
import { Suspense } from 'react'
import { ErrandForm } from '@/components/errand/ErrandForm'
import { getDeliveryFeeRange } from '@/lib/queries/settings'

export const metadata: Metadata = { title: 'Envoyer un colis · Wassalli' }

async function Errand() {
  const range = await getDeliveryFeeRange()
  return <ErrandForm feeRange={range} />
}

export default function EnvoyerPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">Envoyer un colis</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          Un livreur récupère votre colis à l’adresse de votre choix et le dépose où vous voulez, sans passer par une boutique.
        </p>
      </header>
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <Errand />
      </Suspense>
    </main>
  )
}
