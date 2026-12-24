'use client'

import { Pause, Play, Trash2 } from 'lucide-react'
import { useState, useTransition } from 'react'
import { deleteRecurring, updateRecurring } from '@/app/actions/recurring'
import { useLocale, useT } from '@/components/i18n/LocaleProvider'
import { RepeatFields } from '@/components/orders/RepeatFields'
import { formatSchedule } from '@/lib/errand/schedule'
import { dateLocale } from '@/lib/i18n/core'
import type { RecurringOrder } from '@/lib/queries/recurring'
import { REPEAT_DAYS, shortTime, type Repeat } from '@/lib/recurring'

/** Commandes qui partent toutes seules : prochaine date, pause, changement, suppression. */
export function RecurringList({ orders }: { orders: RecurringOrder[] }) {
  const t = useT()
  return (
    <section aria-labelledby="repetees" className="flex flex-col gap-3">
      <h2 id="repetees" className="text-xl font-semibold">
        {t('Commandes répétées')}
      </h2>
      {orders.map((o) => (
        <RecurringCard key={o.id} order={o} />
      ))}
    </section>
  )
}

function RecurringCard({ order }: { order: RecurringOrder }) {
  const t = useT()
  const locale = useLocale()
  const saved: Repeat = { days: order.days, time: shortTime(order.at_time) }
  const [editing, setEditing] = useState<Repeat | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const run = (action: () => Promise<{ error?: string }>) =>
    startTransition(async () => {
      const r = await action()
      setError(r.error ?? null)
      if (!r.error) setEditing(null)
    })

  const days = order.days.length === 7 ? t('Tous les jours') : REPEAT_DAYS.filter((d) => order.days.includes(d.iso)).map((d) => t(d.name)).join(t(', '))
  return (
    <article className="card flex flex-col gap-3 p-4 text-sm">
      <div>
        <h3 className="text-base font-semibold">
          <bdi>{order.shop?.name ?? t('Boutique')}</bdi>
        </h3>
        <p>
          <bdi>{order.summary}</bdi>
        </p>
        <p className="text-zinc-600 dark:text-zinc-400">
          {days} · <bdi dir="ltr">{saved.time}</bdi>
        </p>
        <p className="font-medium">
          {order.is_active ? t('Prochain envoi : {when}', { when: formatSchedule(order.next_run_at, dateLocale(locale)) }) : t('En pause')}
        </p>
      </div>
      {order.last_error && (
        <p role="note" className="rounded-lg bg-amber-100 px-3 py-2 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {t('La dernière n’est pas partie :')} {t(order.last_error)}
        </p>
      )}
      {editing ? (
        <>
          <RepeatFields value={editing} onChange={setEditing} />
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => run(() => updateRecurring(order.id, editing, order.is_active))} className="btn-primary min-h-11">
              {pending ? t('Enregistrement…') : t('Enregistrer')}
            </button>
            <button type="button" onClick={() => setEditing(null)} className="btn-ghost min-h-11">
              {t('Annuler')}
            </button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={pending} onClick={() => run(() => updateRecurring(order.id, saved, !order.is_active))} className="btn-ghost min-h-11">
            {order.is_active ? <Pause aria-hidden className="h-4 w-4" /> : <Play aria-hidden className="h-4 w-4" />}
            {order.is_active ? t('Mettre en pause') : t('Reprendre')}
          </button>
          <button type="button" onClick={() => setEditing(saved)} className="btn-ghost min-h-11">
            {t('Modifier')}
          </button>
          <button
            type="button"
            disabled={pending}
            aria-label={t('Supprimer {name}', { name: order.summary })}
            onClick={() => {
              if (window.confirm(t('Ne plus répéter cette commande ?'))) run(() => deleteRecurring(order.id))
            }}
            className="grid h-11 w-11 place-items-center rounded-full text-red-700 dark:text-red-400"
          >
            <Trash2 aria-hidden className="h-5 w-5" />
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-red-700 dark:text-red-300">
          {t(error)}
        </p>
      )}
    </article>
  )
}
