import type { Metadata } from 'next'
import { Suspense } from 'react'
import { BackLink } from '@/components/layout/BackLink'
import { PointsContent } from '@/components/points/PointsContent'
import { getT } from '@/lib/i18n/server'

export const metadata: Metadata = { title: 'Mes points · Wassalli' }

export default async function BoutiquePointsPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <BackLink href="/boutique" label={t('Accueil')} />
      <h1 className="text-3xl font-bold">{t('Mes points')}</h1>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <PointsContent role="boutique" />
      </Suspense>
    </main>
  )
}
