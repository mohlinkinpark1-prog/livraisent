import { ChevronRight, HandCoins, MapPinned, MessageSquareText, Navigation } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'
import { CourseStops } from '@/components/driver/CourseStops'
import { DriverDocumentsForm } from '@/components/driver/DriverDocumentsForm'
import { DriverRegisterForm } from '@/components/driver/DriverRegisterForm'
import { OnlineToggle } from '@/components/driver/OnlineToggle'
import { RouteArt } from '@/components/layout/RouteArt'
import { EnableNotifications } from '@/components/notifications/EnableNotifications'
import { PointsCard } from '@/components/points/PointsCard'
import { requireRole } from '@/lib/auth/require-role'
import { VEHICLE_LABELS } from '@/lib/driver/vehicles'
import { formatDzd } from '@/lib/money'
import { totalDue } from '@/lib/driver/cash'
import { getDues } from '@/lib/queries/cash'
import { getCurrentCourses } from '@/lib/queries/courses'
import { getDriverDayStats, getMyDocuments, getMyDriver } from '@/lib/queries/driver'
import { getMyPoints } from '@/lib/queries/points'
import { formatRating, getUserCards } from '@/lib/queries/user-cards'
import { createServerSupabase } from '@/lib/supabase/server'
import { getT } from '@/lib/i18n/server'

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="flex flex-col-reverse self-start">
      <dt className="text-sm leading-tight text-brand-muted">{label}</dt>
      <dd className="text-3xl leading-tight font-extrabold tabular-nums">{value}</dd>
    </div>
  )
}

async function LivreurHome() {
  const t = await getT()
  const profile = await requireRole(['client', 'livreur'], '/livreur')
  if (profile.role === 'client') {
    return (
      <>
        <h1 className="text-3xl leading-tight font-bold text-balance">{t('Devenir livreur')}</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          {t('Choisissez votre véhicule, puis envoyez vos documents.')}
        </p>
        <DriverRegisterForm />
      </>
    )
  }

  const supabase = await createServerSupabase() // appelle io() : l'heure ci-dessous est lue à la requête
  const [driver, stats, current, cards, points, dues] = await Promise.all([
    getMyDriver(supabase, profile.id),
    getDriverDayStats(supabase, profile.id, new Date()),
    getCurrentCourses(supabase, profile.id),
    getUserCards(supabase, [profile.id]),
    getMyPoints(supabase),
    getDues(supabase, { driverId: profile.id }),
  ])
  const me = cards[profile.id]
  if (!driver || !driver.is_active) {
    return (
      <>
        <h1 className="text-3xl leading-tight font-bold text-balance">{t('Compte livreur suspendu')}</h1>
        <p className="text-zinc-600 dark:text-zinc-400">{t('Contactez l’équipe Wassalli pour le réactiver.')}</p>
      </>
    )
  }

  if (driver.verification_status !== 'approved') {
    const uploaded = driver.verification_status === 'pending' ? [] : await getMyDocuments(supabase, driver.id)
    return (
      <>
        <header>
          <h1 className="text-3xl leading-tight font-bold text-balance">{t('Bonjour')}{profile.full_name ? ` ${profile.full_name}` : ''}</h1>
          <p className="text-sm text-zinc-500">{t('Véhicule :')} {t(VEHICLE_LABELS[driver.vehicle_type])}</p>
        </header>
        {driver.verification_status === 'pending' ? (
          <section className="card flex flex-col gap-1 p-4">
            <h2 className="text-lg font-bold">{t('Documents en cours de vérification')}</h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {t('Vous pourrez prendre des courses dès qu’ils seront validés.')}
            </p>
          </section>
        ) : (
          <DriverDocumentsForm
            driverId={driver.id}
            vehicle={driver.vehicle_type}
            uploaded={uploaded}
            plateNumber={driver.plate_number}
            rejectionNote={driver.verification_status === 'rejected' ? driver.verification_note : null}
          />
        )}
      </>
    )
  }

  return (
    <>
      <section aria-label={t('Aujourd’hui')} className="panel flex flex-col gap-5 p-5">
        <RouteArt />
        <header className="pe-20">
          <h1 className="text-2xl leading-tight font-bold text-balance">{t('Bonjour')}{profile.full_name ? ` ${profile.full_name}` : ''}</h1>
          <p className="text-sm text-brand-muted">{t('Véhicule :')} {t(VEHICLE_LABELS[driver.vehicle_type])}</p>
        </header>
        <dl className="grid grid-cols-[1.4fr_1fr_1fr] items-end gap-3">
          <Stat value={formatDzd(stats.earnedDzd, t)} label={t('gagnés aujourd’hui')} />
          <Stat value={stats.delivered} label={t(stats.delivered > 1 ? 'livrées aujourd’hui' : 'livrée aujourd’hui')} />
          <Stat value={stats.inProgress} label={t('en cours')} />
        </dl>
      </section>
      <OnlineToggle driverId={driver.id} isOnline={driver.is_online} />
      <EnableNotifications reason={t('Soyez prévenu dès qu’une course est prête près de vous.')} />
      {current.length > 1 && (
        <CourseStops
          courses={current}
          position={driver.current_lat !== null && driver.current_lng !== null ? { lat: driver.current_lat, lng: driver.current_lng } : null}
          t={t}
        />
      )}
      {current.length === 1 && (
        <Link href={`/livreur/course/${current[0].id}`} className="btn-primary min-h-14 text-lg">
          <Navigation aria-hidden className="h-5 w-5" />
          {t('Reprendre ma course en cours')}
        </Link>
      )}
      {driver.is_online && current.length < 2 && (
        <Link href="/livreur/offers" className="btn-ghost">
          <MapPinned aria-hidden className="h-5 w-5" />
          {current.length === 1 ? t('Ajouter une course sur mon trajet') : t('Voir les courses disponibles')}
        </Link>
      )}
      {dues.length > 0 && (
        <Link href="/livreur/gains" className="card flex items-center gap-4 p-4 transition hover:shadow-lift">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-link">
            <HandCoins aria-hidden className="h-5 w-5" />
          </span>
          <span className="flex-1">
            <span className="block font-semibold">{t('{amount} à remettre aux boutiques', { amount: formatDzd(totalDue(dues), t) })}</span>
            <span className="block text-sm text-zinc-500">{t('Voir ma caisse')}</span>
          </span>
          <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-zinc-500 rtl:rotate-180" />
        </Link>
      )}
      {points && <PointsCard points={points} role="livreur" now={new Date()} t={t} />}
      <Link href="/livreur/avis" className="card flex items-center gap-4 p-4 transition hover:shadow-lift">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-link">
            <MessageSquareText aria-hidden className="h-5 w-5" />
          </span>
        <span className="flex-1">
          <span className="block font-semibold">{t('Mes avis')}</span>
          <span className="block text-sm text-zinc-500">{me ? formatRating(me, t) : t('Notes et commentaires des clients')}</span>
        </span>
        <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-zinc-500 rtl:rotate-180" />
      </Link>
    </>
  )
}

export default async function LivreurPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <LivreurHome />
      </Suspense>
    </main>
  )
}
