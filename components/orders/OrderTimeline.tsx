import type { OrderStatus } from '@/lib/types'

const STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'pending', label: 'Commande envoyée' },
  { status: 'accepted', label: 'Acceptée par la boutique' },
  { status: 'ready', label: 'Prête' },
  { status: 'assigned', label: 'Livreur en route' },
  { status: 'picked_up', label: 'Récupérée' },
  { status: 'delivered', label: 'Livrée' },
]

type Props = { status: OrderStatus; cancelReason?: string | null }

/** Frise des étapes d'une commande, ou message final si annulée / échouée. */
export function OrderTimeline({ status, cancelReason }: Props) {
  if (status === 'cancelled' || status === 'failed') {
    const title = status === 'cancelled' ? 'Commande annulée' : 'Livraison impossible'
    return (
      <div role="status" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-200">
        <p className="font-medium">{title}</p>
        {cancelReason && <p className="mt-1">Motif : {cancelReason}</p>}
      </div>
    )
  }

  const current = STEPS.findIndex((step) => step.status === status)
  return (
    <ol className="flex flex-col gap-2" aria-label="Avancement de la commande">
      {STEPS.map((step, index) => {
        const done = index <= current
        return (
          <li
            key={step.status}
            aria-current={index === current ? 'step' : undefined}
            className="flex items-center gap-3"
          >
            <span
              aria-hidden="true"
              className={`h-3 w-3 shrink-0 rounded-full ${done ? 'bg-emerald-600' : 'border border-zinc-300 dark:border-zinc-600'}`}
            />
            <span
              className={`${done ? 'done font-medium' : 'text-zinc-500'} ${index === current ? 'text-emerald-700 dark:text-emerald-400' : ''}`}
            >
              {step.label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
