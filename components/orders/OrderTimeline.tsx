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

type Props = { status: OrderStatus; cancelReason?: string | null; kind?: 'shop' | 'errand' }

/** Frise des étapes d'une commande, ou message final si annulée / échouée. */
export function OrderTimeline({ status, cancelReason, kind = 'shop' }: Props) {
  const t = useT()
  const steps = kind === 'errand' ? ERRAND_STEPS : STEPS
  if (status === 'cancelled' || status === 'failed') {
    const title = status === 'cancelled' ? 'Commande annulée' : 'Livraison impossible'
    return (
      <div role="status" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-200">
        <p className="font-medium">{t(title)}</p>
        {cancelReason && <p className="mt-1">{t('Motif :')} {t(cancelReason)}</p>}
      </div>
    )
  }

  const current = steps.findIndex((step) => step.status === status)
  return (
    <ol className="flex flex-col gap-2" aria-label={t('Avancement de la commande')}>
      {steps.map((step, index) => {
        const done = index <= current
        return (
          <li
            key={step.status}
            aria-current={index === current ? 'step' : undefined}
            className="flex items-center gap-3"
          >
            <span
              aria-hidden="true"
              className={`h-3 w-3 shrink-0 rounded-full ${done ? 'bg-brand' : 'border border-zinc-300 dark:border-zinc-600'}`}
            />
            <span
              className={`${done ? 'done font-medium' : 'text-zinc-500'} ${index === current ? 'text-link' : ''}`}
            >
              {t(step.label)}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
