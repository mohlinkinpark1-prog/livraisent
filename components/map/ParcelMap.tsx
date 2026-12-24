'use client'

import { useMemo } from 'react'
import { useT } from '@/components/i18n/LocaleProvider'
import { MapView } from '@/components/map/MapView'
import { isApproximate } from '@/lib/geo/accuracy'
import type { ParcelTracking } from '@/lib/queries/tracking'

/** Le livreur seul sur la carte : l'adresse du destinataire n'est jamais donnée à cette page. */
export function ParcelMap({ position }: { position: NonNullable<ParcelTracking['position']> }) {
  const t = useT()
  const { lat, lng, accuracy_m } = position
  const markers = useMemo(
    () => [{ lat, lng, label: isApproximate(accuracy_m) ? t('Livreur (position approximative)') : t('Livreur'), color: '#ea580c' }],
    [lat, lng, accuracy_m, t],
  )
  return <MapView center={{ lat, lng }} markers={markers} zoom={14} className="h-72" />
}
