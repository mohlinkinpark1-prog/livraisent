'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { AddressBook } from '@/components/map/AddressBook'
import { AddressPicker } from '@/components/map/AddressPicker'
import { PlaceFields } from '@/components/map/PlaceFields'
import { useDropoff } from '@/hooks/useDropoff'
import { useCart } from '@/hooks/useCart'
import { cartGroups, cartTotal, lineKey, loadCart, removeShop, saveCart } from '@/lib/cart'
import { FeeField, parseFee } from '@/components/orders/FeeField'
import { PromoField, type AppliedPromo } from '@/components/orders/PromoField'
import type { Reward } from '@/lib/queries/referral'
import { useOutOfZone } from '@/hooks/useOutOfZone'
import { useDeliveryDistances } from '@/hooks/useDeliveryDistances'
import { formatDzd } from '@/lib/money'
import type { SavedAddress } from '@/lib/queries/addresses'
import { suggestedFee } from '@/lib/orders/fee'
import { createOrders } from '@/lib/orders/create-order'
import type { DeliveryFeeRange } from '@/lib/queries/settings'
import { useT } from '@/components/i18n/LocaleProvider'

export function CheckoutForm({ feeRange, rewards, savedAddresses = null }: { feeRange: DeliveryFeeRange; rewards?: Reward[]; savedAddresses?: SavedAddress[] | null }) {
  const t = useT()
  const cart = useCart()
  const router = useRouter()
  const { address, place, setPlace, chooseAddress, pickSaved } = useDropoff()
  const [saved, setSaved] = useState(savedAddresses)
  const [notes, setNotes] = useState('')
  /** Prix modifiés par le client, par boutique ; sinon le prix conseillé pour la distance. */
  const [feeInputs, setFeeInputs] = useState<Record<string, string>>({})
  const [promo, setPromo] = useState<AppliedPromo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const groups = cart ? cartGroups(cart) : []
  const distances = useDeliveryDistances(groups.length > 0 ? groups.map((g) => g.shopId) : null, address)
  const tooFar = useOutOfZone(groups.map((g) => g.shopId), address)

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

  const subtotal = cartTotal(cart)
  const feeInput = (shopId: string, i: number) => feeInputs[shopId] ?? String(suggestedFee(feeRange, distances[i] ?? null))
  const fees = groups.map((g, i) => parseFee(feeInput(g.shopId, i), feeRange))
  // Une livraison par boutique
  const deliveryFeeDzd = fees.reduce<number>((sum, fee, i) => sum + (fee ?? suggestedFee(feeRange, distances[i] ?? null)), 0)
  // Le code sert pour une seule boutique
  const discountDzd = Math.min(promo?.discountDzd ?? 0, fees[0] ?? 0)

  function submit() {
    if (!cart) return
    if (!address) {
      setError(t('Choisissez une adresse de livraison'))
      return
    }
    if (fees.includes(null)) {
      setError(t('Prix de livraison entre {min} et {max}', { min: formatDzd(feeRange.minDzd, t), max: formatDzd(feeRange.maxDzd, t) }))
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await createOrders(
        groups.map((g, i) => ({ shopId: g.shopId, deliveryFeeDzd: fees[i] ?? undefined, items: g.lines.map((l) => ({ productId: l.productId, quantity: l.quantity, choices: l.choices })) })),
        { address: address.address, lat: address.lat, lng: address.lng, notes: notes.trim() || undefined, place, promoCode: promo?.code },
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
      <section className="card flex flex-col gap-3 p-4">
        <h2 className="text-lg font-bold">{t('Votre commande')}</h2>
        {groups.length > 1 && (
          <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm">
            {t('{n} boutiques : vous payez une livraison par boutique.', { n: groups.length })}
          </p>
        )}
        {groups.map((g) => (
          <div key={g.shopId} className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold">{g.shopName}</h3>
            <ul className="flex flex-col gap-1 text-sm">
              {g.lines.map((l) => (
                <li key={lineKey(l)} className="flex justify-between gap-2">
                  <span>
                    {l.quantity} × {l.name}
                  </span>
                  <span className="tabular-nums">{formatDzd(l.priceDzd * l.quantity, t)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <Link href="/cart" className="text-action self-start">
          {t('Modifier le panier')}
        </Link>
      </section>

      <section className="card flex flex-col gap-3 p-4">
        <h2 className="text-lg font-bold">{t('Adresse de livraison')}</h2>
        <AddressBook saved={saved} value={address} place={place} onPick={pickSaved} onSaved={setSaved}>
          <AddressPicker value={address} onChange={chooseAddress} />
          {address && <PlaceFields place={place} onChange={setPlace} />}
        </AddressBook>
        {groups.filter((g) => tooFar.includes(g.shopId)).map((g) => (
          <p key={g.shopId} role="alert" className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            <bdi>{g.shopName}</bdi> : {t('Cette boutique ne livre pas aussi loin')}
          </p>
        ))}
        <label className="flex flex-col gap-1 text-sm">
          {t('Indications pour le livreur (bâtiment, étage, repère…)')}
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            rows={2}
            className="border bg-field px-4 py-3 text-base"
          />
        </label>
      </section>

      <section className="card flex flex-col gap-3 p-4">
        <h2 className="text-lg font-bold">{t('Prix de la livraison')}</h2>
        {groups.map((g, i) => (
          <FeeField
            key={g.shopId}
            label={groups.length > 1 ? t('Votre proposition pour {shop} (DA)', { shop: g.shopName }) : t('Votre proposition (DA)')}
            range={feeRange}
            km={distances[i]}
            value={feeInput(g.shopId, i)}
            onChange={(value) => setFeeInputs({ ...feeInputs, [g.shopId]: value })}
          />
        ))}
        <p className="text-sm text-zinc-500">{t('Un livreur peut vous proposer un autre prix.')}</p>
        <PromoField promo={promo} onChange={setPromo} rewards={rewards} />
      </section>

      <section className="card flex flex-col gap-2 p-4">
        <div className="flex justify-between">
          <span>{t('Sous-total')}</span>
          <span className="tabular-nums">{formatDzd(subtotal, t)}</span>
        </div>
        <div className="flex justify-between">
          <span>{groups.length > 1 ? t('Livraisons (proposées, × {n})', { n: groups.length }) : t('Livraison (proposée)')}</span>
          <span className="tabular-nums">{formatDzd(deliveryFeeDzd, t)}</span>
        </div>
        {promo && (
          <div className="flex justify-between font-semibold text-emerald-800 dark:text-emerald-400">
            <span>{t('Code promo')}</span>
            <span className="tabular-nums"><bdi>{'\u200e'}−{formatDzd(discountDzd, t)}</bdi></span>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3 text-xl font-bold">
          <span>{t('Total à payer au livreur')}</span>
          <span className="whitespace-nowrap tabular-nums">{formatDzd(subtotal + deliveryFeeDzd - discountDzd, t)}</span>
        </div>
        <p className="text-sm text-zinc-500">{t('Paiement en espèces à la livraison.')}</p>
      </section>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {t(error)}
        </p>
      )}

      <button
        type="button"
        onClick={submit}
        disabled={pending || (tooFar.length > 0 && tooFar.length === groups.length)}
        className="btn-primary min-h-14 text-lg"
      >
        {pending ? t('Envoi de la commande…') : groups.length > 1 ? t('Commander dans {n} boutiques', { n: groups.length }) : t('Commander')}
      </button>
    </div>
  )
}
