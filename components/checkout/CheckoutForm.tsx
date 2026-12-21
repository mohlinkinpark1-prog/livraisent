'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { AddressPicker, type AddressValue } from '@/components/map/AddressPicker'
import { useCart } from '@/hooks/useCart'
import { cartGroups, cartTotal, loadCart, removeShop, saveCart } from '@/lib/cart'
import { formatDzd } from '@/lib/money'
import { createOrders } from '@/lib/orders/create-order'
import type { DeliveryFeeRange } from '@/lib/queries/settings'
import { useT } from '@/components/i18n/LocaleProvider'

export function CheckoutForm({ feeRange }: { feeRange: DeliveryFeeRange }) {
  const t = useT()
  const cart = useCart()
  const router = useRouter()
  const [address, setAddress] = useState<AddressValue | null>(null)
  const [notes, setNotes] = useState('')
  const [feeInput, setFeeInput] = useState(String(feeRange.suggestedDzd))
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  if (!cart || cart.lines.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 py-12 text-center">
        <p className="text-lg">{t('Votre panier est vide.')}</p>
        <Link href="/" className="btn-primary">
          {t('Voir les boutiques')}
        </Link>
      </div>
    )
  }

  const groups = cartGroups(cart)
  const subtotal = cartTotal(cart)
  const fee = Number(feeInput)
  const feeValid = feeInput.trim() !== '' && Number.isInteger(fee) && fee >= feeRange.minDzd && fee <= feeRange.maxDzd
  // Une livraison par boutique
  const deliveryFeeDzd = (feeValid ? fee : feeRange.suggestedDzd) * groups.length

  function submit() {
    if (!cart) return
    if (!address) {
      setError(t('Choisissez une adresse de livraison'))
      return
    }
    if (!feeValid) {
      setError(t('Prix de livraison entre {min} et {max}', { min: formatDzd(feeRange.minDzd), max: formatDzd(feeRange.maxDzd) }))
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await createOrders(
        groups.map((g) => ({ shopId: g.shopId, items: g.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })) })),
        { address: address.address, lat: address.lat, lng: address.lng, notes: notes.trim() || undefined, deliveryFeeDzd: fee },
      )
      if ('error' in result) {
        setError(result.error)
        return
      }
      // Les boutiques commandées sortent du panier ; celles refusées y restent
      let left = loadCart()
      for (const c of result.created) if (left) left = removeShop(left, c.shopId)
      saveCart(left)
      if (result.failed.length === 0) {
        router.push(result.created.length === 1 ? `/orders/${result.created[0].orderId}` : '/orders')
        return
      }
      const names = (id: string) => groups.find((g) => g.shopId === id)?.shopName ?? ''
      setError(
        [
          result.created.length > 0
            ? t('Commandes envoyées : {shops}.', { shops: result.created.map((c) => names(c.shopId)).join(', ') })
            : '',
          ...result.failed.map((f) => `${names(f.shopId)} : ${t(f.error)}`),
        ]
          .filter(Boolean)
          .join(' '),
      )
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{t('Votre commande')}</h2>
        {groups.length > 1 && (
          <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm">
            {t('{n} boutiques : chacune reçoit sa commande et un livreur s’en charge. Vous payez une livraison par boutique.', { n: groups.length })}
          </p>
        )}
        {groups.map((g) => (
          <div key={g.shopId} className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold">{g.shopName}</h3>
            <ul className="flex flex-col gap-1 text-sm">
              {g.lines.map((l) => (
                <li key={l.productId} className="flex justify-between gap-2">
                  <span>
                    {l.quantity} × {l.name}
                  </span>
                  <span className="tabular-nums">{formatDzd(l.priceDzd * l.quantity)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <Link href="/cart" className="text-sm text-link underline">
          {t('Modifier le panier')}
        </Link>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{t('Adresse de livraison')}</h2>
        <AddressPicker value={address} onChange={setAddress} />
        <label className="flex flex-col gap-1 text-sm">
          {t('Indications pour le livreur (bâtiment, étage, repère…)')}
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            rows={2}
            className="border bg-white px-4 py-3 text-base dark:bg-zinc-900"
          />
        </label>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{t('Prix de la livraison')}</h2>
        <label className="flex flex-col gap-1 text-sm">
          {groups.length > 1 ? t('Votre proposition par boutique (DA)') : t('Votre proposition (DA)')}
          <input
            type="number"
            inputMode="numeric"
            min={feeRange.minDzd}
            max={feeRange.maxDzd}
            step={10}
            value={feeInput}
            onChange={(e) => setFeeInput(e.target.value)}
            aria-invalid={!feeValid}
            className="border bg-white px-4 py-3 text-base tabular-nums dark:bg-zinc-900"
          />
        </label>
        <p className="text-sm text-zinc-500">
          {t('Prix conseillé : {suggested} (entre {min} et {max}). Un livreur accepte votre prix ou vous propose le sien, que vous êtes libre d’accepter.', {
            suggested: formatDzd(feeRange.suggestedDzd),
            min: formatDzd(feeRange.minDzd),
            max: formatDzd(feeRange.maxDzd),
          })}
        </p>
      </section>

      <section className="flex flex-col gap-1 border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <div className="flex justify-between">
          <span>{t('Sous-total')}</span>
          <span className="tabular-nums">{formatDzd(subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>{groups.length > 1 ? t('Livraisons (proposées, × {n})', { n: groups.length }) : t('Livraison (proposée)')}</span>
          <span className="tabular-nums">{formatDzd(deliveryFeeDzd)}</span>
        </div>
        <div className="flex justify-between text-lg font-semibold">
          <span>{t('Total à payer au livreur')}</span>
          <span className="tabular-nums">{formatDzd(subtotal + deliveryFeeDzd)}</span>
        </div>
        <p className="text-sm text-zinc-500">{t('Paiement en espèces à la livraison. Les prix sont vérifiés au moment de la commande.')}</p>
      </section>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {t(error)}
        </p>
      )}

      <button
        type="button"
        onClick={submit}
        disabled={pending}
        className="btn-primary min-h-14 text-lg"
      >
        {pending ? t('Envoi de la commande…') : groups.length > 1 ? t('Commander dans {n} boutiques', { n: groups.length }) : t('Commander')}
      </button>
    </div>
  )
}
