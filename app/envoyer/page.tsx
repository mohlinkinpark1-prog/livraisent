import type { Metadata } from 'next'
import { Suspense } from 'react'
import { ErrandForm } from '@/components/errand/ErrandForm'
import { getDeliveryFeeRange } from '@/lib/queries/settings'
import { getT } from '@/lib/i18n/server'

export const metadata: Metadata = { title: 'Envoyer un colis · Wassalli' }

async function Errand() {
  const range = await getDeliveryFeeRange()
  return <ErrandForm feeRange={range} />
}

export default async function EnvoyerPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">{t('Envoyer un colis')}</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          {t('Un livreur récupère votre colis à l’adresse de votre choix et le dépose où vous voulez, sans passer par une boutique.')}
        </p>
      </header>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <Errand />
      </Suspense>
    </main>
  )
}
