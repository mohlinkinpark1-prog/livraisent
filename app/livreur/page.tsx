import Link from 'next/link'
import { Suspense } from 'react'
import { DriverDocumentsForm } from '@/components/driver/DriverDocumentsForm'
import { DriverRegisterForm } from '@/components/driver/DriverRegisterForm'
import { OnlineToggle } from '@/components/driver/OnlineToggle'
import { EnableNotifications } from '@/components/notifications/EnableNotifications'
import { requireRole } from '@/lib/auth/require-role'
import { VEHICLE_LABELS } from '@/lib/driver/vehicles'
import { formatDzd } from '@/lib/money'
import { getCurrentCourse } from '@/lib/queries/courses'
import { getDriverDayStats, getMyDocuments, getMyDriver } from '@/lib/queries/driver'
import { createServerSupabase } from '@/lib/supabase/server'

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="card p-4">
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-sm text-zinc-500">{label}</p>
    </div>
  )
}

async function LivreurHome() {
  const profile = await requireRole(['client', 'livreur'], '/livreur')
  if (profile.role === 'client') {
    return (
      <>
        <h1 className="text-3xl font-bold">Devenir livreur</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          Livrez les commandes des boutiques de votre quartier, quand vous voulez.
        </p>
        <DriverRegisterForm />
      </>
    )
  }

  const supabase = await createServerSupabase() // appelle io() : l'heure ci-dessous est lue à la requête
  const [driver, stats, current] = await Promise.all([
    getMyDriver(supabase, profile.id),
    getDriverDayStats(supabase, profile.id, new Date()),
    getCurrentCourse(supabase, profile.id),
  ])
  if (!driver || !driver.is_active) {
    return (
      <>
        <h1 className="text-3xl font-bold">Compte livreur suspendu</h1>
        <p className="text-zinc-600 dark:text-zinc-400">Contactez l’équipe Wassalli pour le réactiver.</p>
      </>
    )
  }

  if (driver.verification_status !== 'approved') {
    const uploaded = driver.verification_status === 'pending' ? [] : await getMyDocuments(supabase, driver.id)
    return (
      <>
        <header>
          <h1 className="text-3xl font-bold">Bonjour{profile.full_name ? ` ${profile.full_name}` : ''}</h1>
          <p className="text-sm text-zinc-500">Véhicule : {VEHICLE_LABELS[driver.vehicle_type]}</p>
        </header>
        {driver.verification_status === 'pending' ? (
          <section className="card flex flex-col gap-1 p-4">
            <h2 className="font-medium">Documents en cours de vérification</h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              L’équipe Wassalli vérifie vos documents. Revenez ici : dès qu’ils sont validés, vous pourrez passer en ligne et
              recevoir des courses.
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
      <header>
        <h1 className="text-3xl font-bold">Bonjour{profile.full_name ? ` ${profile.full_name}` : ''}</h1>
        <p className="text-sm text-zinc-500">Véhicule : {VEHICLE_LABELS[driver.vehicle_type]}</p>
      </header>
      <OnlineToggle driverId={driver.id} isOnline={driver.is_online} />
      <EnableNotifications reason="Soyez prévenu dès qu’une course est prête près de vous." />
      <section aria-label="Aujourd’hui" className="grid grid-cols-3 gap-3">
        <Stat value={stats.delivered} label={`livrée${stats.delivered > 1 ? 's' : ''} aujourd’hui`} />
        <Stat value={formatDzd(stats.earnedDzd)} label="gagnés aujourd’hui" />
        <Stat value={stats.inProgress} label="en cours" />
      </section>
      {current && (
        <Link href={`/livreur/course/${current.id}`} className="btn-primary min-h-14 text-lg">
          Reprendre ma course en cours
        </Link>
      )}
      {driver.is_online && !current && (
        <Link href="/livreur/offers" className="flex min-h-12 items-center justify-center rounded-xl border-2 border-link font-semibold text-link hover:bg-brand-soft">
          Voir les courses disponibles
        </Link>
      )}
    </>
  )
}

export default function LivreurPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <LivreurHome />
      </Suspense>
    </main>
  )
}
