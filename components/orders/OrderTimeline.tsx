'use client'

import type { OrderStatus } from '@/lib/types'
import { useT } from '@/components/i18n/LocaleProvider'

const STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'pending', label: 'Commande envoyée' },
  { status: 'accepted', label: 'Acceptée par la boutique' },
  { status: 'ready', label: 'Prête' },
  { status: 'assigned', label: 'Livreur en route' },
  { status: 'picked_up', label: 'Récupérée' },
  { status: 'delivered', label: 'Livrée' },
]

// Livraison libre : pas d'étape boutique, la demande part tout de suite aux livreurs
const ERRAND_STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'ready', label: 'Recherche d’un livreur' },
  { status: 'assigned', label: 'Livreur en route vers le départ' },
  { status: 'picked_up', label: 'Colis récupéré' },
  { status: 'delivered', label: 'Livré' },
]

/** Étapes d'une commande et rang de l'étape en cours (-1 si annulée). */
export function orderSteps(status: OrderStatus, kind: 'shop' | 'errand' = 'shop') {
  const steps = kind === 'errand' ? ERRAND_STEPS : STEPS
  return { steps, current: steps.findIndex((step) => step.status === status) }
}

type Props = { status: OrderStatus; cancelReason?: string | null; kind?: 'shop' | 'errand' }

/** Frise des étapes d'une commande, ou message final si annulée / échouée. */
export function OrderTimeline({ status, cancelReason, kind = 'shop' }: Props) {
  const t = useT()
  const { steps, current } = orderSteps(status, kind)
  if (status === 'cancelled' || status === 'failed') {
    const title = status === 'cancelled' ? 'Commande annulée' : 'Livraison impossible'
    return (
      <div role="status" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-200">
        <p className="font-medium">{t(title)}</p>
        {cancelReason && <p className="mt-1">{t('Motif :')} {t(cancelReason)}</p>}
      </div>
    )
  }

  const finished = status === 'delivered'
  return (
    <ol className="flex flex-col" aria-label={t('Avancement de la commande')}>
      {steps.map((step, index) => {
        const past = index < current || (finished && index === current)
        const now = index === current && !finished
        const last = index === steps.length - 1
        return (
          <li key={step.status} aria-current={index === current ? 'step' : undefined} className="relative flex gap-3 pb-3 last:pb-0">
            {/* trait vertical qui relie les étapes, plein jusqu'à l'étape en cours */}
            {!last && (
              <span
                aria-hidden="true"
                className={`absolute start-[0.6875rem] top-6 bottom-0 w-0.5 ${index < current ? 'bg-brand' : 'bg-zinc-300 dark:bg-zinc-700'}`}
              />
            )}
            <span aria-hidden="true" className="relative grid h-6 w-6 shrink-0 place-items-center">
              {now && <span className="absolute inset-0 animate-ping rounded-full bg-accent/30 motion-reduce:animate-none" />}
              <span
                className={`relative grid place-items-center rounded-full text-[0.625rem] font-bold text-white ${
                  past ? 'h-5 w-5 bg-brand' : now ? 'h-6 w-6 bg-accent ring-4 ring-accent/20' : 'h-3 w-3 border-2 border-zinc-300 dark:border-zinc-600'
                }`}
              >
                {past && '✓'}
              </span>
            </span>
            <span className={`flex flex-wrap items-center gap-2 pt-0.5 ${now ? 'font-bold' : past ? 'font-medium' : 'text-zinc-500'}`}>
              <span className={index <= current ? 'done' : undefined}>{t(step.label)}</span>
              {now && (
                <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-fg">{t('En cours')}</span>
              )}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
