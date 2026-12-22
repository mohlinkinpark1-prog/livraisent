'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { AddressPicker, type AddressValue } from '@/components/map/AddressPicker'
import { formatDzd } from '@/lib/money'
import { scheduleError, SCHEDULE_MIN_MINUTES, SCHEDULE_MAX_DAYS, toLocalInput } from '@/lib/errand/schedule'
import { createErrand } from '@/lib/orders/create-errand'
import type { DeliveryFeeRange } from '@/lib/queries/settings'
import { useT } from '@/components/i18n/LocaleProvider'

const fieldClass = 'border bg-surface px-4 py-3 text-base'
const PHONE_RE = /^0[5-7][0-9]{8}$/

/** Livraison libre : un colis d'une adresse à une autre, sans boutique. */
export function ErrandForm({ feeRange, myPhone = '', purchaseLimitDzd }: {
  feeRange: DeliveryFeeRange
  myPhone?: string
  /** Plafond d'achats de ce client ; 0 = invité, il lui faut un compte. Absent = maximum général. */
  purchaseLimitDzd?: number
}) {
  const t = useT()
  const router = useRouter()
  const [pickup, setPickup] = useState<AddressValue | null>(null)
  const [dropoff, setDropoff] = useState<AddressValue | null>(null)
  const [description, setDescription] = useState('')
  const [pickupPhone, setPickupPhone] = useState(myPhone)
  const [recipientPhone, setRecipientPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [feeInput, setFeeInput] = useState(String(feeRange.suggestedDzd))
  const [withPurchase, setWithPurchase] = useState(false)
  const [whatsappPhone, setWhatsappPhone] = useState('')
  const [budgetInput, setBudgetInput] = useState('')
  const [scheduled, setScheduled] = useState(false)
  const [whenInput, setWhenInput] = useState('')
  const [whenBounds, setWhenBounds] = useState({ min: '', max: '' })
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const fee = Number(feeInput)
  const feeValid = feeInput.trim() !== '' && Number.isInteger(fee) && fee >= feeRange.minDzd && fee <= feeRange.maxDzd
  const generalMax = feeRange.purchaseMaxDzd ?? 10_000
  const purchaseMax = purchaseLimitDzd ?? generalMax
  const needsAccount = withPurchase && purchaseMax === 0
  const budget = Number(budgetInput)
  const budgetValid = !withPurchase || (budgetInput.trim() !== '' && Number.isInteger(budget) && budget >= 1 && budget <= purchaseMax)

  function submit() {
    if (needsAccount) return setError(t('Créez un compte pour demander des achats'))
    if (!pickup) return setError(t('Choisissez l’adresse de départ'))
    if (!dropoff) return setError(t('Choisissez l’adresse de livraison'))
    if (!PHONE_RE.test(pickupPhone.trim())) return setError(t('Téléphone au départ obligatoire (ex. 0555123456)'))
    if (!PHONE_RE.test(recipientPhone.trim())) return setError(t('Téléphone du destinataire obligatoire (ex. 0555123456)'))
    if (!description.trim()) return setError(t('Décrivez ce qu’il faut livrer'))
    if (withPurchase && !myPhone && !PHONE_RE.test(whatsappPhone.trim())) return setError(t('Votre numéro WhatsApp est obligatoire (ex. 0555123456)'))
    if (!budgetValid) return setError(t('Budget d’achat entre 1 et {max}', { max: formatDzd(purchaseMax) }))
    if (!feeValid) return setError(t('Prix de livraison entre {min} et {max}', { min: formatDzd(feeRange.minDzd), max: formatDzd(feeRange.maxDzd) }))
    const when = scheduled ? new Date(whenInput) : null
    const whenError = when ? scheduleError(when, new Date()) : null
    if (whenError) return setError(t(whenError))
    setError(null)
    startTransition(async () => {
      const result = await createErrand({
        pickup,
        dropoff,
        description: description.trim(),
        deliveryFeeDzd: fee,
        pickupPhone: pickupPhone.trim(),
        recipientPhone: recipientPhone.trim(),
        notes: notes.trim() || undefined,
        purchaseBudgetDzd: withPurchase ? budget : undefined,
        whatsappPhone: withPurchase && !myPhone ? whatsappPhone.trim() : undefined,
        scheduledFor: when ? when.toISOString() : undefined,
      })
      if ('error' in result) setError(result.error)
      else router.push(`/orders/${result.orderId}`)
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">1. {withPurchase ? t('Où le livreur fait les achats') : t('Où le livreur récupère le colis')}</h2>
        <AddressPicker value={pickup} onChange={setPickup} label="Adresse de départ" markerLabel="Départ" summaryLabel="Départ :" mapFirst />
        <label className="flex flex-col gap-1 text-sm">
          {t('Téléphone au départ')}
          <input type="tel" inputMode="tel" required autoComplete="tel" value={pickupPhone} onChange={(e) => setPickupPhone(e.target.value)} placeholder="0555123456" className={fieldClass} />
        </label>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{t('2. Où le livrer')}</h2>
        <AddressPicker value={dropoff} onChange={setDropoff} label="Adresse de livraison" markerLabel="Arrivée" summaryLabel="Arrivée :" mapFirst />
        <label className="flex flex-col gap-1 text-sm">
          {t('Téléphone du destinataire')}
          <input type="tel" inputMode="tel" required value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} placeholder="0555123456" className={fieldClass} />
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
                withPurchase === o.value ? 'border-brand bg-brand text-brand-fg' : 'border-transparent bg-surface shadow-soft'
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
        {needsAccount && (
          <div className="card flex flex-col gap-3 p-4 text-sm">
            <p>{t('Le livreur avance l’argent de vos achats : il faut un compte pour ce service. Pour transporter un colis, le compte n’est pas nécessaire.')}</p>
            <Link href="/signup?next=/envoyer" className="btn-primary">{t('Créer un compte')}</Link>
          </div>
        )}
        {withPurchase && !needsAccount && (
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
              {t('Le livreur avance l’argent, jusqu’à {max}. Vous lui payez le ticket et la livraison à l’arrivée.', { max: formatDzd(purchaseMax) })}
              {purchaseMax < generalMax && ` ${t('Ce plafond augmente à chaque commande livrée.')}`}
            </p>
            {!myPhone && (
              <label className="flex flex-col gap-1 text-sm">
                {t('Votre numéro WhatsApp')}
                <input type="tel" inputMode="tel" autoComplete="tel" required value={whatsappPhone} onChange={(e) => setWhatsappPhone(e.target.value)} placeholder="0555123456" className={fieldClass} />
              </label>
            )}
            <p className="text-sm text-zinc-500">
              {t('La première fois, vous confirmez votre numéro par WhatsApp après l’envoi. Le livreur n’achète rien avant.')}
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
          {t('Prix conseillé : {suggested} (entre {min} et {max}). Vous payez le livreur en espèces et vous recevez un code à donner au destinataire.', {
            suggested: formatDzd(feeRange.suggestedDzd),
            min: formatDzd(feeRange.minDzd),
            max: formatDzd(feeRange.maxDzd),
          })}
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{t('5. Quand')}</h2>
        <div role="radiogroup" aria-label={t('Quand')} className="grid grid-cols-2 gap-2">
          {[
            { value: false, label: 'Dès maintenant' },
            { value: true, label: 'Programmer' },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              role="radio"
              aria-checked={scheduled === o.value}
              onClick={() => {
                setScheduled(o.value)
                if (!o.value) return
                const now = Date.now()
                setWhenBounds({
                  min: toLocalInput(new Date(now + SCHEDULE_MIN_MINUTES * 60_000)),
                  max: toLocalInput(new Date(now + SCHEDULE_MAX_DAYS * 86_400_000)),
                })
                if (!whenInput) setWhenInput(toLocalInput(new Date(now + 60 * 60_000)))
              }}
              className={`min-h-11 rounded-xl border px-3 text-sm font-semibold transition ${
                scheduled === o.value ? 'border-brand bg-brand text-brand-fg' : 'border-transparent bg-surface shadow-soft'
              }`}
            >
              {t(o.label)}
            </button>
          ))}
        </div>
        {scheduled && (
          <>
            <label className="flex flex-col gap-1 text-sm">
              {t('Date et heure de la course')}
              <input
                type="datetime-local"
                value={whenInput}
                min={whenBounds.min}
                max={whenBounds.max}
                onChange={(e) => setWhenInput(e.target.value)}
                className={fieldClass}
              />
            </label>
            <p className="text-sm text-zinc-500">
              {t('Les livreurs voient la course 30 minutes avant l’heure choisie.')}
            </p>
          </>
        )}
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
