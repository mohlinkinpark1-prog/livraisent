import Link from 'next/link'
import { Suspense } from 'react'
import { OffersMap } from '@/components/driver/OffersMap'
import { RefreshButton } from '@/components/shop/RefreshButton'
import { PointsCard } from '@/components/points/PointsCard'
import { requireRole } from '@/lib/auth/require-role'
import { onTrial } from '@/lib/points'
import { getMyCounterOffers } from '@/lib/queries/counter-offers'
import { getCurrentCourse, getDemandZones, getOpenCourses } from '@/lib/queries/courses'
import { getMyDriver } from '@/lib/queries/driver'
import { getMyPoints } from '@/lib/queries/points'
import { getUserCards } from '@/lib/queries/user-cards'
import { createServerSupabase } from '@/lib/supabase/server'
import { getT } from '@/lib/i18n/server'

async function OffersContent() {
  const t = await getT()
  const profile = await requireRole('livreur', '/livreur/offers')
  const supabase = await createServerSupabase()
  const driver = await getMyDriver(supabase, profile.id)

  if (!driver?.is_online) {
    return (
      <>
        <h1 className="text-3xl font-bold">{t('Courses disponibles')}</h1>
        <p className="text-zinc-600 dark:text-zinc-400">{t('Vous êtes hors ligne : passez en ligne pour voir les courses.')}</p>
        <Link href="/livreur" className="text-link underline">
          {t('Aller à mon espace')}
        </Link>
      </>
    )
  }

  const position = driver.current_lat !== null && driver.current_lng !== null ? { lat: driver.current_lat, lng: driver.current_lng } : null
  const [current, offers, myCounters, points, zones] = await Promise.all([
    getCurrentCourse(supabase, profile.id),
    getOpenCourses(supabase, position),
    getMyCounterOffers(supabase, profile.id),
    getMyPoints(supabase),
    getDemandZones(supabase),
  ])
  const customers = await getUserCards(supabase, offers.map((o) => o.customer_id))

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-bold">{t('Courses disponibles')}</h1>
        <RefreshButton />
      </header>
      {current && (
        <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm">
          {t('Vous avez une course en cours.')}{' '}
          <Link href={`/livreur/course/${current.id}`} className="font-medium text-link underline">
            {t('La reprendre')}
          </Link>{' '}
          {t('avant d’en accepter une autre.')}
        </p>
      )}
      {points && !points.canAccept && <PointsCard points={points} role="livreur" now={new Date()} t={t} />}
      {!position && <p className="text-sm text-zinc-500">{t('Position inconnue : les distances s’afficheront dès que le GPS répond.')}</p>}
      {offers.length === 0 && <p className="text-zinc-500">{t('Aucune course prête pour le moment.')}</p>}
      {(offers.length > 0 || position) && (
        <OffersMap
          offers={offers}
          position={position}
          zones={zones}
          disabled={current !== null || points?.canAccept === false}
          freeTrial={points !== null && onTrial(points, new Date())}
          counters={Object.fromEntries(myCounters)}
          customers={customers}
        />
      )}
    </>
  )
}

export default async function OffersPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement des courses…')}</p>}>
        <OffersContent />
      </Suspense>
    </main>
  )
}
