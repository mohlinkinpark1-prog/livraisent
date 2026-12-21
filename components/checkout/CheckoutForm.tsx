'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { AddressPicker, type AddressValue } from '@/components/map/AddressPicker'
import { useCart } from '@/hooks/useCart'
import { cartTotal, saveCart } from '@/lib/cart'
import { formatDzd } from '@/lib/money'
import { createOrder } from '@/lib/orders/create-order'
import type { DeliveryFeeRange } from '@/lib/queries/settings'

export function CheckoutForm({ feeRange }: { feeRange: DeliveryFeeRange }) {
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
        <p className="text-lg">Votre panier est vide.</p>
        <Link href="/" className="btn-primary">
          Voir les boutiques
        </Link>
      </div>
    )
  }

  const subtotal = cartTotal(cart)
  const fee = Number(feeInput)
  const feeValid = feeInput.trim() !== '' && Number.isInteger(fee) && fee >= feeRange.minDzd && fee <= feeRange.maxDzd
  const deliveryFeeDzd = feeValid ? fee : feeRange.suggestedDzd

  function submit() {
    if (!cart) return
    if (!address) {
      setError('Choisissez une adresse de livraison')
      return
    }
    if (!feeValid) {
      setError(`Prix de livraison entre ${formatDzd(feeRange.minDzd)} et ${formatDzd(feeRange.maxDzd)}`)
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await createOrder({
        shopId: cart.shopId,
        items: cart.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        address: address.address,
        lat: address.lat,
        lng: address.lng,
        notes: notes.trim() || undefined,
        deliveryFeeDzd: fee,
      })
      if ('error' in result) {
        setError(result.error)
        return
      }
      saveCart(null)
      router.push(`/orders/${result.orderId}`)
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Votre commande · {cart.shopName}</h2>
        <ul className="flex flex-col gap-1 text-sm">
          {cart.lines.map((l) => (
            <li key={l.productId} className="flex justify-between gap-2">
              <span>
                {l.quantity} × {l.name}
              </span>
              <span className="tabular-nums">{formatDzd(l.priceDzd * l.quantity)}</span>
            </li>
          ))}
        </ul>
        <Link href="/cart" className="text-sm text-link underline">
          Modifier le panier
        </Link>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Adresse de livraison</h2>
        <AddressPicker value={address} onChange={setAddress} />
        <label className="flex flex-col gap-1 text-sm">
          Indications pour le livreur (bâtiment, étage, repère…)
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
        <h2 className="font-medium">Prix de la livraison</h2>
        <label className="flex flex-col gap-1 text-sm">
          Votre proposition (DA)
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
          Prix conseillé : {formatDzd(feeRange.suggestedDzd)} (entre {formatDzd(feeRange.minDzd)} et {formatDzd(feeRange.maxDzd)}).
          Un livreur accepte votre prix ou vous propose le sien, que vous êtes libre d’accepter.
        </p>
      </section>

      <section className="flex flex-col gap-1 border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <div className="flex justify-between">
          <span>Sous-total</span>
          <span className="tabular-nums">{formatDzd(subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>Livraison (proposée)</span>
          <span className="tabular-nums">{formatDzd(deliveryFeeDzd)}</span>
        </div>
        <div className="flex justify-between text-lg font-semibold">
          <span>Total à payer au livreur</span>
          <span className="tabular-nums">{formatDzd(subtotal + deliveryFeeDzd)}</span>
        </div>
        <p className="text-sm text-zinc-500">Paiement en espèces à la livraison. Les prix sont vérifiés au moment de la commande.</p>
      </section>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={submit}
        disabled={pending}
        className="btn-primary min-h-14 text-lg"
      >
        {pending ? 'Envoi de la commande…' : 'Commander'}
      </button>
    </div>
  )
}
