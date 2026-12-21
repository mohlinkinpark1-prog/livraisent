'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { AddressPicker, type AddressValue } from '@/components/map/AddressPicker'
import { formatDzd } from '@/lib/money'
import { createErrand } from '@/lib/orders/create-errand'
import type { DeliveryFeeRange } from '@/lib/queries/settings'
import { useT } from '@/components/i18n/LocaleProvider'

const fieldClass = 'border bg-white px-4 py-3 text-base dark:bg-zinc-900'

/** Livraison libre : un colis d'une adresse à une autre, sans boutique. */
export function ErrandForm({ feeRange }: { feeRange: DeliveryFeeRange }) {
  const t = useT()
  const router = useRouter()
  const [pickup, setPickup] = useState<AddressValue | null>(null)
  const [dropoff, setDropoff] = useState<AddressValue | null>(null)
  const [description, setDescription] = useState('')
  const [pickupPhone, setPickupPhone] = useState('')
  const [recipientPhone, setRecipientPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [feeInput, setFeeInput] = useState(String(feeRange.suggestedDzd))
  const [withPurchase, setWithPurchase] = useState(false)
  const [budgetInput, setBudgetInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const fee = Number(feeInput)
  const feeValid = feeInput.trim() !== '' && Number.isInteger(fee) && fee >= feeRange.minDzd && fee <= feeRange.maxDzd
  const purchaseMax = feeRange.purchaseMaxDzd ?? 10_000
  const budget = Number(budgetInput)
  const budgetValid = !withPurchase || (budgetInput.trim() !== '' && Number.isInteger(budget) && budget >= 1 && budget <= purchaseMax)

  function submit() {
    if (!pickup) return setError(t('Choisissez l’adresse de départ'))
    if (!dropoff) return setError(t('Choisissez l’adresse de livraison'))
    if (!description.trim()) return setError(t('Décrivez ce qu’il faut livrer'))
    if (!budgetValid) return setError(t('Budget d’achat entre 1 et {max}', { max: formatDzd(purchaseMax) }))
    if (!feeValid) return setError(t('Prix de livraison entre {min} et {max}', { min: formatDzd(feeRange.minDzd), max: formatDzd(feeRange.maxDzd) }))
    setError(null)
    startTransition(async () => {
      const result = await createErrand({
        pickup,
        dropoff,
        description: description.trim(),
        deliveryFeeDzd: fee,
        pickupPhone: pickupPhone.trim() || undefined,
        recipientPhone: recipientPhone.trim() || undefined,
        notes: notes.trim() || undefined,
        purchaseBudgetDzd: withPurchase ? budget : undefined,
      })
      if ('error' in result) setError(result.error)
      else router.push(`/orders/${result.orderId}`)
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">1. {withPurchase ? t('Où le livreur fait les achats') : t('Où le livreur récupère le colis')}</h2>
        <AddressPicker value={pickup} onChange={setPickup} label="Adresse de départ" markerLabel="Départ" />
        <label className="flex flex-col gap-1 text-sm">
          {t('Téléphone sur place (facultatif)')}
          <input type="tel" inputMode="tel" value={pickupPhone} onChange={(e) => setPickupPhone(e.target.value)} placeholder="0555123456" className={fieldClass} />
        </label>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{t('2. Où le livrer')}</h2>
        <AddressPicker value={dropoff} onChange={setDropoff} label="Adresse de livraison" markerLabel="Arrivée" />
        <label className="flex flex-col gap-1 text-sm">
          {t('Téléphone du destinataire (facultatif)')}
          <input type="tel" inputMode="tel" value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} placeholder="0555123456" className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t('Indications pour le livreur (bâtiment, étage, repère…)')}
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={2} className={fieldClass} />
        </label>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{t('3. Quoi livrer')}</h2>
        <div role="radiogroup" aria-label={t('Type de course')} className="grid grid-cols-2 gap-2">
          {[
            { value: false, label: 'Transporter un colis' },
            { value: true, label: 'Acheter pour moi' },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              role="radio"
              aria-checked={withPurchase === o.value}
              onClick={() => setWithPurchase(o.value)}
              className={`min-h-11 rounded-xl border px-3 text-sm font-semibold transition ${
                withPurchase === o.value ? 'border-brand bg-brand text-brand-fg' : 'border-black/10 bg-white dark:border-white/10 dark:bg-zinc-900'
              }`}
            >
              {t(o.label)}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1 text-sm">
          {withPurchase ? t('Liste des achats') : t('Description du colis')}
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={300}
            placeholder={withPurchase ? t('Ex. 2 kg de tomates, 1 pain, 1 bouteille d’eau') : t('Ex. un sac de vêtements, des clés, un carton moyen')}
            className={fieldClass}
          />
        </label>
        {withPurchase && (
          <>
            <label className="flex flex-col gap-1 text-sm">
              {t('Budget maximum des achats (DA)')}
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={purchaseMax}
                step={50}
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                aria-invalid={!budgetValid}
                className={`${fieldClass} tabular-nums`}
              />
            </label>
            <p className="text-sm text-zinc-500">
              {t('Le livreur avance l’argent (jusqu’à {max}), photographie le ticket de caisse et vous le rembourse à la livraison : vous payez le montant du ticket plus la livraison.', { max: formatDzd(purchaseMax) })}
            </p>
          </>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{t('4. Prix de la livraison')}</h2>
        <label className="flex flex-col gap-1 text-sm">
          {t('Votre proposition (DA)')}
          <input
            type="number"
            inputMode="numeric"
            min={feeRange.minDzd}
            max={feeRange.maxDzd}
            step={10}
            value={feeInput}
            onChange={(e) => setFeeInput(e.target.value)}
            aria-invalid={!feeValid}
            className={`${fieldClass} tabular-nums`}
          />
        </label>
        <p className="text-sm text-zinc-500">
          {t('Prix conseillé : {suggested} (entre {min} et {max}). Un livreur accepte votre prix ou vous propose le sien. Vous payez le livreur en espèces ; le destinataire lui donne le code de livraison que vous recevrez.', {
            suggested: formatDzd(feeRange.suggestedDzd),
            min: formatDzd(feeRange.minDzd),
            max: formatDzd(feeRange.maxDzd),
          })}
        </p>
      </section>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {t(error)}
        </p>
      )}

      <button type="button" onClick={submit} disabled={pending} className="btn-primary min-h-14 text-lg">
        {pending ? t('Envoi…') : `${t('Trouver un livreur')} · ${feeValid ? formatDzd(fee) : '…'}${withPurchase ? ` + ${t('achats')}` : ''}`}
      </button>
    </div>
  )
}
