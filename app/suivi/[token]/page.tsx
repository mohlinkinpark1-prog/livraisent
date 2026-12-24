import { PackageSearch } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'
import { AutoRefresh } from '@/components/live/AutoRefresh'
import { ParcelMap } from '@/components/map/ParcelMap'
import { OrderTimeline } from '@/components/orders/OrderTimeline'
import { VEHICLE_LABELS, type VehicleType } from '@/lib/driver/vehicles'
import { formatSchedule } from '@/lib/errand/schedule'
import { formatKm } from '@/lib/geo/distance'
import { formatDuration } from '@/lib/geo/route'
import { dateLocale } from '@/lib/i18n/core'
import { getLocale, getT, pageTitle } from '@/lib/i18n/server'
import { isTerminal } from '@/lib/orders/state-machine'
import { minutesLeft, trackParcel } from '@/lib/queries/tracking'
import { createServerSupabase } from '@/lib/supabase/server'

type Props = { params: Promise<{ token: string }> }

// Le lien est un secret : ni moteur de recherche, ni adresse transmise aux autres sites
export const generateMetadata = pageTitle('Suivre un colis', { robots: { index: false, follow: false }, referrer: 'no-referrer' })

async function Tracking({ params }: Props) {
  const { token } = await params
  const [parcel, t, locale] = await Promise.all([createServerSupabase().then((s) => trackParcel(s, token)), getT(), getLocale()])
  if (!parcel) {
    return (
      <section className="card flex flex-col items-center gap-3 p-6 text-center">
        <PackageSearch aria-hidden className="h-10 w-10 text-zinc-500" />
        <h1 className="text-2xl font-bold">{t('Ce lien de suivi n’est plus valable')}</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('Demandez le nouveau lien à la personne qui vous envoie le colis.')}</p>
      </section>
    )
  }
  const moving = parcel.status === 'picked_up'
  return (
    <>
      {!isTerminal(parcel.status) && <AutoRefresh everyMs={moving ? 15_000 : 30_000} />}
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl leading-tight font-bold text-balance">{t('Votre colis')}</h1>
        {parcel.sender && <p className="text-zinc-600 dark:text-zinc-400">{t('Envoyé par {name}', { name: parcel.sender })}</p>}
      </header>
      {parcel.scheduled_for && !parcel.driver && (
        <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm">
          {t('Course programmée pour {when}', { when: formatSchedule(parcel.scheduled_for, dateLocale(locale)) })}
        </p>
      )}
      {parcel.position && (
        <section aria-label={t('Position du livreur')} className="flex flex-col gap-3">
          {parcel.km_left !== null && (
            <p role="status" className="panel p-5">
              <span className="block text-2xl leading-snug font-bold">{t('Arrivée dans environ {time}', { time: formatDuration(minutesLeft(parcel.km_left) * 60, t) })}</span>
              <span className="text-brand-muted">{t('Encore {km}', { km: formatKm(parcel.km_left, t) })}</span>
            </p>
          )}
          {parcel.shared && <p className="text-sm text-zinc-500">{t('Le livreur fait aussi une autre livraison sur son trajet : il peut arriver un peu plus tard.')}</p>}
          <ParcelMap position={parcel.position} />
        </section>
      )}
      {parcel.driver && !isTerminal(parcel.status) && (
        <p className="card p-4">
          {t('Livreur')} : <bdi className="font-semibold">{parcel.driver}</bdi>
          {parcel.vehicle && ` · ${t(VEHICLE_LABELS[parcel.vehicle as VehicleType] ?? parcel.vehicle)}`}
        </p>
      )}
      <div className="card p-4">
        <OrderTimeline status={parcel.status} kind="errand" />
      </div>
      {moving && (
        <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm">
          {t('Le livreur vous demandera un code à 4 chiffres : c’est l’expéditeur qui vous le donne.')}
        </p>
      )}
      <p className="text-sm text-zinc-500">
        {t('Livré par Wassalli.')}{' '}
        <Link href="/envoyer" className="text-link underline">
          {t('Envoyer un colis')}
        </Link>
      </p>
    </>
  )
}

export default async function TrackingPage(props: Props) {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <Tracking {...props} />
      </Suspense>
    </main>
  )
}
