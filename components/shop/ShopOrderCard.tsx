'use client'

import { Check, PackageCheck, PackageX, Printer, X } from 'lucide-react'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { acceptOrder, markOrderReady, rejectOrder } from '@/app/actions/shop-orders'
import { reportMissing } from '@/app/actions/missing'
import { UnconfirmedBadge } from '@/components/orders/ConfirmClient'
import { OrderStatusBadge } from '@/components/orders/OrderStatusBadge'
import { formatDzd } from '@/lib/money'
import { pointsCost } from '@/lib/points'
import { canTransition, isTerminal } from '@/lib/orders/state-machine'
import type { ShopOrder } from '@/lib/queries/shop-orders'
import { dangerButton, errorBox, inputClass, primaryButton, secondaryButton } from './boutique-ui'
import { useT } from '@/components/i18n/LocaleProvider'
import { FR_DATE_LOCALE } from '@/lib/i18n/core'

const REASONS = ['Produit en rupture', 'Boutique sur le point de fermer', 'Adresse trop loin']

/** Une commande reçue, avec les actions permises par son statut. */
export function ShopOrderCard({ order, freeTrial = false }: { order: ShopOrder; freeTrial?: boolean }) {
  const t = useT()
  const [error, setError] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState(false)
  const [missing, setMissing] = useState<string[] | null>(null)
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
  const waiting = Boolean(order.missing_asked_at) && order.status === 'accepted'
  const canReportMissing = !waiting && (order.status === 'pending' || order.status === 'accepted') && order.items.length > 1
  const canCancel = canTransition(order.status, 'cancelled', 'boutique')
  const time = new Date(order.created_at).toLocaleTimeString(FR_DATE_LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Algiers',
  })

  return (
    <article className="flex flex-col gap-3 card p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-lg leading-snug font-bold">{t('Commande de {time}', { time })}</p>
          <p className="text-sm text-zinc-500">
            {t('N°')} {order.id.slice(0, 8)}
          </p>
        </div>
        <OrderStatusBadge status={order.status} />
      </header>

      {order.needs_confirmation && !isTerminal(order.status) && <UnconfirmedBadge />}

      <ul className="flex flex-col gap-1">
        {order.items.map((item, i) => (
          <li key={i} className="flex justify-between gap-2">
            <span className={item.missing ? 'line-through' : undefined}>
              {item.quantity} × {item.product_name}
            </span>
            <span className="tabular-nums">{formatDzd(item.line_total_dzd, t)}</span>
          </li>
        ))}
      </ul>

      <dl className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1 border-t border-line pt-3 text-sm">
        <dt>{t('Total payé par le client')}</dt>
        <dd className="text-end tabular-nums">{formatDzd(order.total_dzd, t)}</dd>
        <dt className="font-semibold">{t('Votre part (remise par le livreur)')}</dt>
        <dd className="text-end text-lg font-bold tabular-nums">{formatDzd(order.shop_amount_dzd, t)}</dd>
        <dt className="text-zinc-500">{freeTrial ? t('Points (gratuit pendant l’essai)') : t('Points, retirés à la livraison')}</dt>
        <dd className="text-end tabular-nums text-zinc-500">{pointsCost(order.shop_amount_dzd)}</dd>
      </dl>

      <p className="text-sm">
        <span className="text-zinc-500">{t('Livraison :')} </span>
        {t(order.delivery_address)}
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

      {waiting && (
        <p role="status" className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {t('Le client doit dire s’il veut le reste. Attendez sa réponse avant de préparer.')}
        </p>
      )}

      {missing ? (
        <form
          className="flex flex-col gap-2 text-sm"
          onSubmit={(e) => {
            e.preventDefault()
            run(() => reportMissing(order.id, missing), () => setMissing(null))
          }}
        >
          <fieldset>
            <legend className="font-medium">{t('Que manque-t-il ?')}</legend>
            {order.items.map((item) => (
              <label key={item.id} className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  checked={missing.includes(item.id!)}
                  onChange={(e) => setMissing(e.target.checked ? [...missing, item.id!] : missing.filter((id) => id !== item.id))}
                />
                <bdi>{item.product_name}</bdi>
              </label>
            ))}
          </fieldset>
          <p className="text-zinc-500">{t('Le client choisit de recevoir le reste ou d’annuler. La commande est acceptée sans ces produits.')}</p>
          <div className="flex gap-2">
            <button type="submit" disabled={pending || missing.length === 0} className={`${primaryButton} min-h-11`}>
              {t('Demander au client')}
            </button>
            <button type="button" onClick={() => setMissing(null)} className={secondaryButton}>
              {t('Retour')}
            </button>
          </div>
        </form>
      ) : rejecting ? (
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
            <button type="submit" disabled={pending} className="min-h-11 rounded-full bg-red-700 px-5 font-bold text-white hover:bg-red-800 disabled:opacity-60">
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
            <button type="button" disabled={pending} onClick={() => run(() => acceptOrder(order.id))} className={`${primaryButton} min-h-13 w-full text-lg`}>
              <Check aria-hidden className="h-5 w-5" />
              {t('Accepter')}
            </button>
          )}
          {order.status === 'accepted' && !waiting && (
            <button type="button" disabled={pending} onClick={() => run(() => markOrderReady(order.id))} className={`${primaryButton} min-h-13 w-full text-lg`}>
              <PackageCheck aria-hidden className="h-5 w-5" />
              {t('Commande prête')}
            </button>
          )}
          <Link href={`/boutique/orders/${order.id}/ticket`} className={`${secondaryButton} min-h-11`}>
            <Printer aria-hidden className="h-5 w-5" />
            {t('Bon à imprimer')}
          </Link>
          {canReportMissing && (
            <button type="button" disabled={pending} onClick={() => setMissing([])} className={`${secondaryButton} min-h-11`}>
              <PackageX aria-hidden className="h-5 w-5" />
              {t('Produit manquant')}
            </button>
          )}
          {canCancel && (
            <button type="button" disabled={pending} onClick={() => setRejecting(true)} className={dangerButton}>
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
