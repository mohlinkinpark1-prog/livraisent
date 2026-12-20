'use client'

import { useState, useTransition } from 'react'
import { acceptOrder, markOrderReady, rejectOrder } from '@/app/actions/shop-orders'
import { OrderStatusBadge } from '@/components/orders/OrderStatusBadge'
import { formatDzd } from '@/lib/money'
import { canTransition } from '@/lib/orders/state-machine'
import type { ShopOrder } from '@/lib/queries/shop-orders'
import { errorBox, inputClass, primaryButton, secondaryButton } from './boutique-ui'

const REASONS = ['Produit en rupture', 'Boutique sur le point de fermer', 'Adresse trop loin']

/** Une commande reçue, avec les actions permises par son statut. */
export function ShopOrderCard({ order }: { order: ShopOrder }) {
  const [error, setError] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [pending, startTransition] = useTransition()

  function run(action: () => Promise<{ error?: string }>, onOk?: () => void) {
    setError(null)
    startTransition(async () => {
      const result = await action()
      if (result.error) setError(result.error)
      else onOk?.()
    })
  }

  // Une commande prête déjà prise par un livreur ne peut plus être annulée par la boutique
  const canCancel = canTransition(order.status, 'cancelled', 'boutique')
  const time = new Date(order.created_at).toLocaleTimeString('fr-DZ', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Algiers',
  })

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <header className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold">Commande de {time}</p>
          <p className="text-sm text-zinc-500">N° {order.id.slice(0, 8)}</p>
        </div>
        <OrderStatusBadge status={order.status} />
      </header>

      <ul className="text-sm">
        {order.items.map((item, i) => (
          <li key={i} className="flex justify-between gap-2">
            <span>
              {item.quantity} × {item.product_name}
            </span>
            <span className="tabular-nums">{formatDzd(item.line_total_dzd)}</span>
          </li>
        ))}
      </ul>

      <dl className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1 border-t border-zinc-200 pt-2 text-sm dark:border-zinc-800">
        <dt>Total payé par le client</dt>
        <dd className="text-right tabular-nums">{formatDzd(order.total_dzd)}</dd>
        <dt className="font-semibold">Votre part (remise par le livreur)</dt>
        <dd className="text-right font-semibold tabular-nums text-link">{formatDzd(order.shop_amount_dzd)}</dd>
      </dl>

      <p className="text-sm">
        <span className="text-zinc-500">Livraison : </span>
        {order.delivery_address}
      </p>
      {order.notes && (
        <p className="text-sm">
          <span className="text-zinc-500">Indications : </span>
          {order.notes}
        </p>
      )}
      {order.status === 'cancelled' && order.cancel_reason && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Motif : {order.cancel_reason}</p>
      )}

      {rejecting ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            run(() => rejectOrder(order.id, reason), () => setRejecting(false))
          }}
        >
          <label className="flex flex-col gap-1 text-sm">
            Motif (le client le verra)
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} required className={inputClass} autoFocus />
          </label>
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => (
              <button key={r} type="button" onClick={() => setReason(r)} className={secondaryButton}>
                {r}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className="min-h-11 rounded-lg bg-red-700 px-4 font-medium text-white hover:bg-red-800 disabled:opacity-60">
              {order.status === 'pending' ? 'Refuser la commande' : 'Annuler la commande'}
            </button>
            <button type="button" onClick={() => setRejecting(false)} className={secondaryButton}>
              Retour
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {order.status === 'pending' && (
            <button type="button" disabled={pending} onClick={() => run(() => acceptOrder(order.id))} className={`${primaryButton} min-h-11`}>
              Accepter
            </button>
          )}
          {order.status === 'accepted' && (
            <button type="button" disabled={pending} onClick={() => run(() => markOrderReady(order.id))} className={`${primaryButton} min-h-11`}>
              Commande prête
            </button>
          )}
          {canCancel && (
            <button type="button" disabled={pending} onClick={() => setRejecting(true)} className={`${secondaryButton} min-h-11`}>
              {order.status === 'pending' ? 'Refuser' : 'Annuler'}
            </button>
          )}
        </div>
      )}
      {order.status === 'ready' && <p className="text-sm text-zinc-500">En attente d’un livreur.</p>}

      {error && (
        <p role="alert" className={errorBox}>
          {error}
        </p>
      )}
    </article>
  )
}
