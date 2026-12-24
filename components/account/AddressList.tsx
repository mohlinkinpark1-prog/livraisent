'use client'

import { DoorOpen, Trash2 } from 'lucide-react'
import { useState, useTransition } from 'react'
import { deleteAddress, saveAddress } from '@/app/actions/addresses'
import { useT } from '@/components/i18n/LocaleProvider'
import { placeOf } from '@/components/map/AddressBook'
import { PlaceFields } from '@/components/map/PlaceFields'
import type { Place } from '@/lib/orders/place'
import type { SavedAddress } from '@/lib/queries/addresses'

export function AddressList({ addresses }: { addresses: SavedAddress[] }) {
  const t = useT()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  /** Adresse dont on change le repère ou la photo. */
  const [editing, setEditing] = useState<{ id: string; place: Place } | null>(null)

  function savePlace(a: SavedAddress, place: Place) {
    startTransition(async () => {
      const r = await saveAddress({ label: a.label, address: a.address, lat: a.lat, lng: a.lng, place })
      setError('error' in r ? r.error : null)
      if (!('error' in r)) setEditing(null)
    })
  }

  return (
    <>
      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {addresses.map((a) => (
          <li key={a.id} className="flex flex-col gap-3 py-2">
            <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium"><bdi>{t(a.label)}</bdi></p>
              <p className="text-sm text-zinc-500"><bdi>{t(a.address)}</bdi></p>
              {a.landmark && <p className="text-sm"><bdi>{a.landmark}</bdi></p>}
            </div>
            <button
              type="button"
              aria-expanded={editing?.id === a.id}
              aria-label={t('Repère et photo de la porte : {name}', { name: t(a.label) })}
              onClick={() => setEditing(editing?.id === a.id ? null : { id: a.id, place: placeOf(a) })}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-link"
            >
              <DoorOpen aria-hidden className="h-5 w-5" />
            </button>
            <button
              type="button"
              disabled={pending}
              aria-label={t('Supprimer {name}', { name: a.label })}
              onClick={() =>
                startTransition(async () => {
                  const r = await deleteAddress(a.id)
                  setError(r.error ?? null)
                })
              }
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-red-700 dark:text-red-400"
            >
              <Trash2 aria-hidden className="h-5 w-5" />
            </button>
            </div>
            {editing?.id === a.id && (
              <div className="flex flex-col gap-3">
                <PlaceFields place={editing.place} onChange={(place) => setEditing({ id: a.id, place })} />
                <button type="button" disabled={pending} onClick={() => savePlace(a, editing.place)} className="btn-primary min-h-11 self-start">
                  {pending ? t('Enregistrement…') : t('Enregistrer')}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {t(error)}
        </p>
      )}
    </>
  )
}
