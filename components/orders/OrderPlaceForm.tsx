'use client'

import { DoorOpen } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { setOrderPlace } from '@/app/actions/place'
import { useT } from '@/components/i18n/LocaleProvider'
import { PlaceFields } from '@/components/map/PlaceFields'
import { EMPTY_PLACE, type Place } from '@/lib/orders/place'

/** Sur la page d'une commande en cours : ajouter ou changer le repère et la photo de la porte. */
export function OrderPlaceForm({ orderId, initial }: { orderId: string; initial: Place | null }) {
  const t = useT()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState<Place>(initial ?? EMPTY_PLACE)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-ghost">
        <DoorOpen aria-hidden className="h-5 w-5" />
        {initial ? t('Changer le repère ou la photo de la porte') : t('Aider le livreur à trouver la porte')}
      </button>
    )
  }
  return (
    <section aria-label={t('Aider le livreur à trouver la porte')} className="card flex flex-col gap-3 p-4">
      <PlaceFields place={place} onChange={setPlace} />
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {t(error)}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          className="btn-primary min-h-11"
          onClick={() =>
            startTransition(async () => {
              const r = await setOrderPlace(orderId, place)
              setError(r.error ?? null)
              if (r.error) return
              setOpen(false)
              router.refresh()
            })
          }
        >
          {pending ? t('Enregistrement…') : t('Enregistrer')}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn-ghost min-h-11">
          {t('Annuler')}
        </button>
      </div>
    </section>
  )
}
