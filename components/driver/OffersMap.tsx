'use client'

import { useMemo, useState } from 'react'
import { CourseOfferCard } from '@/components/driver/CourseOfferCard'
import { useT } from '@/components/i18n/LocaleProvider'
import { MapView } from '@/components/map/MapView'
import { defaultCenter } from '@/lib/config'
import { groupByPickup, nextInGroup } from '@/lib/driver/offer-groups'
import type { Point } from '@/lib/geo/distance'
import type { MapMarker } from '@/lib/geo/map-markers'
import { formatDzd } from '@/lib/money'
import type { CounterOffer } from '@/lib/queries/counter-offers'
import type { CourseOffer, DemandZone } from '@/lib/queries/courses'
import type { UserCard } from '@/lib/queries/user-cards'

const FILTERS = [
  { kind: null, label: 'Toutes' },
  { kind: 'shop', label: 'Boutiques' },
  { kind: 'errand', label: 'Colis' },
] as const

type Props = {
  /** Déjà triées : la plus proche d'abord. */
  offers: CourseOffer[]
  position: Point | null
  zones: DemandZone[]
  disabled: boolean
  /** Déjà en course : km en plus des seules courses qu'il peut ajouter. null : aucune course en cours. */
  extraKm: Record<string, number> | null
  freeTrial: boolean
  counters: Record<string, CounterOffer>
  customers: Record<string, UserCard>
}

/** Courses prêtes : un prix par lieu de retrait sur la carte, la course choisie dessous, puis les autres. */
export function OffersMap({ offers, position, zones, disabled, extraKm, freeTrial, counters, customers }: Props) {
  const t = useT()
  const [kind, setKind] = useState<'shop' | 'errand' | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const mixed = offers.some((o) => o.kind === 'shop') && offers.some((o) => o.kind === 'errand')
  // Le filtre disparaît avec la dernière course d'un type : ne pas garder un écran vide
  const visible = useMemo(() => (mixed && kind ? offers.filter((o) => o.kind === kind) : offers), [offers, mixed, kind])
  // Une course prise par un autre disparaît : la plus proche la remplace
  const selected = visible.find((o) => o.id === selectedId) ?? visible[0] ?? null
  const others = visible.filter((o) => o !== selected)

  const markers = useMemo(() => {
    const list: MapMarker[] = groupByPickup(visible).map((group) => {
      const active = group.offers.find((o) => o.id === selected?.id)
      const shown = active ?? group.offers[0]
      const price = formatDzd(shown.delivery_fee_dzd, t)
      const more = group.offers.length - 1
      const place = shown.kind === 'errand' ? t('Point de départ') : (shown.pickup?.name ?? t('Boutique'))
      return {
        id: group.id,
        lat: group.lat,
        lng: group.lng,
        // \u2068…\u2069 isole le prix : « 150 دج » garde son sens à côté de « +1 »
        price: more > 0 ? `\u2068${price}\u2069 +${more}` : price,
        label: `${place} : ${price}${more > 0 ? ` (${t('{n} courses ici', { n: group.offers.length })})` : ''}`,
        selected: Boolean(active),
        onSelect: () => setSelectedId(nextInGroup(group, selected?.id ?? null)),
      }
    })
    if (selected) list.push({ id: 'home', icon: 'home', lat: selected.delivery_lat, lng: selected.delivery_lng, label: t('Livraison') })
    if (position) list.push({ id: 'me', icon: 'me', lat: position.lat, lng: position.lng, label: t('Vous') })
    return list
  }, [visible, selected, position, t])

  const guide = useMemo(
    () =>
      selected?.pickup
        ? [...(position ? [position] : []), selected.pickup, { lat: selected.delivery_lat, lng: selected.delivery_lng }]
        : null,
    [selected, position],
  )
  const fit = useMemo(() => [...(position ? [position] : []), ...visible.flatMap((o) => (o.pickup ? [o.pickup] : [])), ...(guide ?? [])], [position, visible, guide])

  const card = (o: CourseOffer) => (
    <CourseOfferCard key={o.id} offer={o} extraKm={extraKm?.[o.id]} disabled={disabled || (extraKm !== null && !(o.id in extraKm))} freeTrial={freeTrial} myCounter={counters[o.id] ?? null} customer={customers[o.customer_id]} />
  )

  return (
    <>
      {mixed && (
        <div role="group" aria-label={t('Types de courses')} className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              aria-pressed={kind === f.kind}
              onClick={() => setKind(f.kind)}
              className={`min-h-11 rounded-full px-4 text-sm font-semibold ${kind === f.kind ? 'bg-brand text-brand-fg' : 'neu-inset text-zinc-700 dark:text-zinc-300'}`}
            >
              {t(f.label)} · {f.kind ? offers.filter((o) => o.kind === f.kind).length : offers.length}
            </button>
          ))}
        </div>
      )}
      <section aria-label={t('Carte des courses')} className="flex flex-col gap-2">
        <MapView
          center={position ?? selected?.pickup ?? defaultCenter()}
          markers={markers}
          guide={guide}
          zones={zones}
          fit={fit}
          className="h-[42svh] min-h-72 rounded-3xl!"
        />
        {zones.length > 0 && (
          <p className="flex items-center gap-2 text-sm text-zinc-500">
            <span aria-hidden className="h-4 w-4 shrink-0 rounded-full bg-accent/30" />
            {t('Zones avec le plus de commandes ces 14 derniers jours')}
          </p>
        )}
      </section>
      {selected && card(selected)}
      {others.length > 0 && <h2 className="text-xl font-bold">{t('Autres courses')}</h2>}
      {others.map(card)}
    </>
  )
}
