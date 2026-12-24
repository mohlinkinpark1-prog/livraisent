'use client'

import { CalendarClock } from 'lucide-react'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { repeatOrder } from '@/app/actions/recurring'
import { useT } from '@/components/i18n/LocaleProvider'
import { RepeatFields } from '@/components/orders/RepeatFields'
import { REPEAT_DAYS, type Repeat } from '@/lib/recurring'

/** « Le pain chaque matin » : répéter cette commande certains jours, à une heure choisie. */
export function RepeatOrder({ orderId }: { orderId: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState(false)
  const [value, setValue] = useState<Repeat>({ days: REPEAT_DAYS.map((d) => d.iso), time: '07:00' })
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  if (done) {
    return (
      <p role="status" className="rounded-xl bg-brand-soft px-3 py-2 text-sm">
        {t('C’est noté : cette commande partira toute seule.')}{' '}
        <Link href="/orders" className="text-link underline">
          {t('Voir mes commandes répétées')}
        </Link>
      </p>
    )
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-ghost">
        <CalendarClock aria-hidden className="h-5 w-5" />
        {t('Répéter cette commande')}
      </button>
    )
  }
  return (
    <section aria-labelledby="repeter" className="card flex flex-col gap-3 p-4">
      <h2 id="repeter" className="text-lg font-bold">
        {t('Répéter cette commande')}
      </h2>
      <RepeatFields value={value} onChange={setValue} />
      <p className="text-sm text-zinc-500">
        {t('Mêmes produits, même adresse, aux prix du jour. Vous êtes prévenu à chaque envoi et vous pouvez arrêter quand vous voulez.')}
      </p>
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
              const r = await repeatOrder(orderId, value)
              setError(r.error ?? null)
              setDone(!r.error)
            })
          }
        >
          {pending ? t('Enregistrement…') : t('Répéter')}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn-ghost min-h-11">
          {t('Annuler')}
        </button>
      </div>
    </section>
  )
}
