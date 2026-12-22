'use client'

import { Check, PackageCheck, Printer, X } from 'lucide-react'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { acceptOrder, markOrderReady, rejectOrder } from '@/app/actions/shop-orders'
import { UnconfirmedBadge } from '@/components/orders/ConfirmClient'
import { OrderStatusBadge } from '@/components/orders/OrderStatusBadge'
import { formatDzd } from '@/lib/money'
import { pointsCost } from '@/lib/points'
import { canTransition, isTerminal } from '@/lib/orders/state-machine'
import type { ShopOrder } from '@/lib/queries/shop-orders'
import { errorBox, inputClass, primaryButton, secondaryButton } from './boutique-ui'
import { useT } from '@/components/i18n/LocaleProvider'
import { FR_DATE_LOCALE } from '@/lib/i18n/core'

const REASONS = ['Produit en rupture', 'Boutique sur le point de fermer', 'Adresse trop loin']

/** Une commande reçue, avec les actions permises par son statut. */
export function ShopOrderCard({ order, freeTrial = false }: { order: ShopOrder; freeTrial?: boolean }) {
  const t = useT()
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
  const time = new Date(order.created_at).toLocaleTimeString(FR_DATE_LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Algiers',
  })

  return (
    <article className="flex flex-col gap-3 card p-4">
      <header className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{t('Commande de {time}', { time })}</p>
          <p className="text-sm text-zinc-500">
            {t('N°')} {order.id.slice(0, 8)}
          </p>
        </div>
        <OrderStatusBadge status={order.status} />
      </header>

      {order.needs_confirmation && !isTerminal(order.status) && <UnconfirmedBadge />}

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
        <dt>{t('Total payé par le client')}</dt>
        <dd className="text-end tabular-nums">{formatDzd(order.total_dzd)}</dd>
        <dt className="font-semibold">{t('Votre part (remise par le livreur)')}</dt>
        <dd className="text-end font-semibold tabular-nums text-link">{formatDzd(order.shop_amount_dzd)}</dd>
        <dt className="text-zinc-500">{freeTrial ? t('Points (gratuit pendant l’essai)') : t('Points, retirés à la livraison')}</dt>
        <dd className="text-end tabular-nums text-zinc-500">{pointsCost(order.shop_amount_dzd)}</dd>
      </dl>

      <p className="text-sm">
        <span className="text-zinc-500">{t('Livraison :')} </span>
        {order.delivery_address}
      </p>
      {order.notes && (
        <p className="text-sm">
          <span className="text-zinc-500">{t('Indications :')} </span>
          {order.notes}
        </p>
      )}
      {(order.status === 'cancelled' || order.status === 'failed') && order.cancel_reason && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('Motif :')} {t(order.cancel_reason)}</p>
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
            {t('Motif (le client le verra)')}
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} required className={inputClass} autoFocus />
          </label>
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => (
              <button key={r} type="button" onClick={() => setReason(t(r))} className={secondaryButton}>
                {t(r)}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className="min-h-11 rounded-lg bg-red-700 px-4 font-medium text-white hover:bg-red-800 disabled:opacity-60">
              {order.status === 'pending' ? t('Refuser la commande') : t('Annuler la commande')}
            </button>
            <button type="button" onClick={() => setRejecting(false)} className={secondaryButton}>
              {t('Retour')}
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {order.status === 'pending' && (
            <button type="button" disabled={pending} onClick={() => run(() => acceptOrder(order.id))} className={`${primaryButton} min-h-11`}>
              <Check aria-hidden className="h-5 w-5" />
              {t('Accepter')}
            </button>
          )}
          {order.status === 'accepted' && (
            <button type="button" disabled={pending} onClick={() => run(() => markOrderReady(order.id))} className={`${primaryButton} min-h-11`}>
              <PackageCheck aria-hidden className="h-5 w-5" />
              {t('Commande prête')}
            </button>
          )}
          <Link href={`/boutique/orders/${order.id}/ticket`} className={`${secondaryButton} min-h-11`}>
            <Printer aria-hidden className="h-5 w-5" />
            {t('Bon à imprimer')}
          </Link>
          {canCancel && (
            <button type="button" disabled={pending} onClick={() => setRejecting(true)} className={`${secondaryButton} min-h-11`}>
              <X aria-hidden className="h-5 w-5" />
              {order.status === 'pending' ? t('Refuser') : t('Annuler')}
            </button>
          )}
        </div>
      )}
      {order.status === 'ready' && <p className="text-sm text-zinc-500">{t('En attente d’un livreur.')}</p>}

      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
    </article>
  )
}
