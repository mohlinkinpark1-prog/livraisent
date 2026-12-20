import Link from 'next/link'
import { Suspense } from 'react'
import { DriverRegisterForm } from '@/components/driver/DriverRegisterForm'
import { OnlineToggle } from '@/components/driver/OnlineToggle'
import { EnableNotifications } from '@/components/notifications/EnableNotifications'
import { requireRole } from '@/lib/auth/require-role'
import { VEHICLE_LABELS } from '@/lib/driver/vehicles'
import { formatDzd } from '@/lib/money'
import { getCurrentCourse } from '@/lib/queries/courses'
import { getDriverDayStats, getMyDriver } from '@/lib/queries/driver'
import { createServerSupabase } from '@/lib/supabase/server'

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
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
        <h1 className="text-2xl font-semibold">Devenir livreur</h1>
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
        <h1 className="text-2xl font-semibold">Compte livreur suspendu</h1>
        <p className="text-zinc-600 dark:text-zinc-400">Contactez l’équipe Livraisent pour le réactiver.</p>
      </>
    )
  }

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold">Bonjour{profile.full_name ? ` ${profile.full_name}` : ''}</h1>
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
        <Link href={`/livreur/course/${current.id}`} className="flex min-h-14 items-center justify-center rounded-xl bg-accent text-lg font-semibold text-accent-fg hover:bg-accent-hover">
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
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-4 sm:p-8">
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <LivreurHome />
      </Suspense>
    </main>
  )
}
