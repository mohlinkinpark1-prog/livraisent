'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { AddressPicker, type AddressValue } from '@/components/map/AddressPicker'
import { formatDzd } from '@/lib/money'
import { createErrand } from '@/lib/orders/create-errand'
import type { DeliveryFeeRange } from '@/lib/queries/settings'

const fieldClass = 'border bg-white px-4 py-3 text-base dark:bg-zinc-900'

/** Livraison libre : un colis d'une adresse à une autre, sans boutique. */
export function ErrandForm({ feeRange }: { feeRange: DeliveryFeeRange }) {
  const router = useRouter()
  const [pickup, setPickup] = useState<AddressValue | null>(null)
  const [dropoff, setDropoff] = useState<AddressValue | null>(null)
  const [description, setDescription] = useState('')
  const [pickupPhone, setPickupPhone] = useState('')
  const [recipientPhone, setRecipientPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [feeInput, setFeeInput] = useState(String(feeRange.suggestedDzd))
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const fee = Number(feeInput)
  const feeValid = feeInput.trim() !== '' && Number.isInteger(fee) && fee >= feeRange.minDzd && fee <= feeRange.maxDzd

  function submit() {
    if (!pickup) return setError('Choisissez l’adresse de départ')
    if (!dropoff) return setError('Choisissez l’adresse de livraison')
    if (!description.trim()) return setError('Décrivez ce qu’il faut livrer')
    if (!feeValid) return setError(`Prix de livraison entre ${formatDzd(feeRange.minDzd)} et ${formatDzd(feeRange.maxDzd)}`)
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
      })
      if ('error' in result) setError(result.error)
      else router.push(`/orders/${result.orderId}`)
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">1. Où le livreur récupère le colis</h2>
        <AddressPicker value={pickup} onChange={setPickup} label="Adresse de départ" markerLabel="Départ" />
        <label className="flex flex-col gap-1 text-sm">
          Téléphone sur place (facultatif)
          <input type="tel" inputMode="tel" value={pickupPhone} onChange={(e) => setPickupPhone(e.target.value)} placeholder="0555123456" className={fieldClass} />
        </label>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">2. Où le livrer</h2>
        <AddressPicker value={dropoff} onChange={setDropoff} label="Adresse de livraison" markerLabel="Arrivée" />
        <label className="flex flex-col gap-1 text-sm">
          Téléphone du destinataire (facultatif)
          <input type="tel" inputMode="tel" value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} placeholder="0555123456" className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Indications pour le livreur (bâtiment, étage, repère…)
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={2} className={fieldClass} />
        </label>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">3. Quoi livrer</h2>
        <label className="flex flex-col gap-1 text-sm">
          Description du colis
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={300}
            placeholder="Ex. un sac de vêtements, des clés, un carton moyen"
            className={fieldClass}
          />
        </label>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">4. Prix de la livraison</h2>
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
            className={`${fieldClass} tabular-nums`}
          />
        </label>
        <p className="text-sm text-zinc-500">
          Prix conseillé : {formatDzd(feeRange.suggestedDzd)} (entre {formatDzd(feeRange.minDzd)} et {formatDzd(feeRange.maxDzd)}). Un
          livreur accepte votre prix ou vous propose le sien. Vous payez le livreur en espèces ; le destinataire lui donne le code de
          livraison que vous recevrez.
        </p>
      </section>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}

      <button type="button" onClick={submit} disabled={pending} className="btn-primary min-h-14 text-lg">
        {pending ? 'Envoi…' : `Trouver un livreur · ${feeValid ? formatDzd(fee) : '…'}`}
      </button>
    </div>
  )
}
