'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { AddressBook } from '@/components/map/AddressBook'
import { AddressPicker, type AddressValue } from '@/components/map/AddressPicker'
import { PlaceFields } from '@/components/map/PlaceFields'
import { useDropoff } from '@/hooks/useDropoff'
import { FeeField, parseFee } from '@/components/orders/FeeField'
import { PromoField, type AppliedPromo } from '@/components/orders/PromoField'
import type { SavedAddress } from '@/lib/queries/addresses'
import type { Reward } from '@/lib/queries/referral'
import { useDeliveryDistances } from '@/hooks/useDeliveryDistances'
import { formatDzd } from '@/lib/money'
import { scheduleError, SCHEDULE_MIN_MINUTES, SCHEDULE_MAX_DAYS, toLocalInput } from '@/lib/errand/schedule'
import { suggestedFee } from '@/lib/orders/fee'
import { createErrand } from '@/lib/orders/create-errand'
import type { DeliveryFeeRange } from '@/lib/queries/settings'
import { useT } from '@/components/i18n/LocaleProvider'

const fieldClass = 'border bg-field px-4 py-3 text-base'
const PHONE_RE = /^0[5-7][0-9]{8}$/

/** Titre d'une étape : son numéro dans un rond, puis ce qu'il faut remplir. */
function StepTitle({ n, children }: { n: string; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 text-lg leading-tight font-bold">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand text-base text-brand-fg tabular-nums">{n}</span>
      {children}
    </h2>
  )
}

/** Livraison libre : un colis d'une adresse à une autre, sans boutique. */
export function ErrandForm({ feeRange, myPhone = '', purchaseLimitDzd, rewards, savedAddresses = null }: {
  feeRange: DeliveryFeeRange
  rewards?: Reward[]
  savedAddresses?: SavedAddress[] | null
  myPhone?: string
  /** Plafond d'achats de ce client ; 0 = invité, il lui faut un compte. Absent = maximum général. */
  purchaseLimitDzd?: number
}) {
  const t = useT()
  const router = useRouter()
  const [pickup, setPickup] = useState<AddressValue | null>(null)
  const { address: dropoff, place, setPlace, chooseAddress: setDropoff, pickSaved } = useDropoff()
  const [saved, setSaved] = useState(savedAddresses)
  const [description, setDescription] = useState('')
  const [pickupPhone, setPickupPhone] = useState(myPhone)
  const [recipientPhone, setRecipientPhone] = useState('')
  const [notes, setNotes] = useState('')
  /** Prix modifié par le client ; sinon le prix conseillé pour la distance. */
  const [feeTyped, setFeeTyped] = useState<string | null>(null)
  const [withPurchase, setWithPurchase] = useState(false)
  const [whatsappPhone, setWhatsappPhone] = useState('')
  const [budgetInput, setBudgetInput] = useState('')
  const [scheduled, setScheduled] = useState(false)
  const [whenInput, setWhenInput] = useState('')
  const [whenBounds, setWhenBounds] = useState({ min: '', max: '' })
  const [promo, setPromo] = useState<AppliedPromo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const [km] = useDeliveryDistances(pickup ? [{ lat: pickup.lat, lng: pickup.lng }] : null, dropoff)
  const feeInput = feeTyped ?? String(suggestedFee(feeRange, km ?? null))
  const fee = parseFee(feeInput, feeRange)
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
    if (!budgetValid) return setError(t('Budget d’achat entre 1 et {max}', { max: formatDzd(purchaseMax, t) }))
    if (fee === null) return setError(t('Prix de livraison entre {min} et {max}', { min: formatDzd(feeRange.minDzd, t), max: formatDzd(feeRange.maxDzd, t) }))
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
        place,
        purchaseBudgetDzd: withPurchase ? budget : undefined,
        whatsappPhone: withPurchase && !myPhone ? whatsappPhone.trim() : undefined,
        scheduledFor: when ? when.toISOString() : undefined,
        promoCode: promo?.code,
      })
      if ('error' in result) setError(result.error)
      else router.push(`/orders/${result.orderId}`)
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-col gap-3 p-4">
        <StepTitle n="1">{withPurchase ? t('Où le livreur fait les achats') : t('Où le livreur récupère le colis')}</StepTitle>
        <AddressBook saved={saved} value={pickup} onPick={setPickup} onSaved={setSaved}>
          <AddressPicker value={pickup} onChange={setPickup} label="Adresse de départ" markerLabel="Départ" summaryLabel="Départ :" mapFirst />
        </AddressBook>
        <label className="flex flex-col gap-1 text-sm">
          {t('Téléphone au départ')}
          <input type="tel" inputMode="tel" required autoComplete="tel" value={pickupPhone} onChange={(e) => setPickupPhone(e.target.value)} placeholder="0555123456" className={fieldClass} />
        </label>
      </section>

      <section className="card flex flex-col gap-3 p-4">
        <StepTitle n="2">{t('2. Où le livrer').replace(/^\S+\s/, '')}</StepTitle>
        <AddressBook saved={saved} value={dropoff} place={place} onPick={pickSaved} onSaved={setSaved}>
          <AddressPicker value={dropoff} onChange={setDropoff} label="Adresse de livraison" markerLabel="Arrivée" summaryLabel="Arrivée :" mapFirst />
          {dropoff && <PlaceFields place={place} onChange={setPlace} />}
        </AddressBook>
        <label className="flex flex-col gap-1 text-sm">
          {t('Téléphone du destinataire')}
          <input type="tel" inputMode="tel" required value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} placeholder="0555123456" className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t('Indications pour le livreur (bâtiment, étage, repère…)')}
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={2} className={fieldClass} />
        </label>
      </section>

      <section className="card flex flex-col gap-3 p-4">
        <StepTitle n="3">{t('3. Quoi livrer').replace(/^\S+\s/, '')}</StepTitle>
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
              className="chip px-3 text-center"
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
          <div className="flex flex-col gap-3 rounded-2xl bg-brand-soft p-4 text-sm">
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
              {t('Le livreur avance l’argent, jusqu’à {max}. Vous lui payez le ticket et la livraison à l’arrivée.', { max: formatDzd(purchaseMax, t) })}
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

      <section className="card flex flex-col gap-3 p-4">
        <StepTitle n="4">{t('4. Prix de la livraison').replace(/^\S+\s/, '')}</StepTitle>
        <FeeField label={t('Votre proposition (DA)')} range={feeRange} km={km} value={feeInput} onChange={setFeeTyped} />
        <p className="text-sm text-zinc-500">
          {t('Vous payez le livreur en espèces et vous recevez un code à donner au destinataire.')}
        </p>
        <PromoField promo={promo} onChange={setPromo} rewards={rewards} />
      </section>

      <section className="card flex flex-col gap-3 p-4">
        <StepTitle n="5">{t('5. Quand').replace(/^\S+\s/, '')}</StepTitle>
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
              className="chip px-3 text-center"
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
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {t(error)}
        </p>
      )}

      <button type="button" onClick={submit} disabled={pending} className="btn-primary min-h-14 text-lg">
        {pending ? t('Envoi…') : `${t('Trouver un livreur')} · ${fee !== null ? formatDzd(fee - Math.min(promo?.discountDzd ?? 0, fee), t) : '…'}${withPurchase ? ` + ${t('achats')}` : ''}`}
      </button>
    </div>
  )
}
