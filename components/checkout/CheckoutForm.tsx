'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { AddressPicker, type AddressValue } from '@/components/map/AddressPicker'
import { useCart } from '@/hooks/useCart'
import { cartTotal, saveCart } from '@/lib/cart'
import { formatDzd } from '@/lib/money'
import { createOrder } from '@/lib/orders/create-order'

export function CheckoutForm({ deliveryFeeDzd }: { deliveryFeeDzd: number }) {
  const cart = useCart()
  const router = useRouter()
  const [address, setAddress] = useState<AddressValue | null>(null)
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  if (!cart || cart.lines.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 py-12 text-center">
        <p className="text-lg">Votre panier est vide.</p>
        <Link href="/" className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700">
          Voir les boutiques
        </Link>
      </div>
    )
  }

  const subtotal = cartTotal(cart)

  function submit() {
    if (!cart) return
    if (!address) {
      setError('Choisissez une adresse de livraison')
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
    <div className="flex flex-col gap-6">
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
        <Link href="/cart" className="text-sm text-emerald-700 underline dark:text-emerald-400">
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
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900"
          />
        </label>
      </section>

      <section className="flex flex-col gap-1 border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <div className="flex justify-between">
          <span>Sous-total</span>
          <span className="tabular-nums">{formatDzd(subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>Livraison</span>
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
        className="rounded-lg bg-emerald-600 px-4 py-3 font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
      >
        {pending ? 'Envoi de la commande…' : 'Commander'}
      </button>
    </div>
  )
}
