'use client'

import { useState, useTransition } from 'react'
import { adminCancelOrder, adminUnlockDeliveryCode, reviewDriver, setAccountActive, updatePricing } from '@/app/actions/admin'
import { resolveReport } from '@/app/actions/reports'
import { dangerButton, errorBox, inputClass, primaryButton, secondaryButton } from '@/components/shop/boutique-ui'
import type { Pricing } from '@/lib/queries/admin'

export function useAction() {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const run = (fn: () => Promise<{ error?: string }>, onOk?: () => void) => {
    setError(null)
    startTransition(async () => {
      const r = await fn()
      if (r.error) setError(r.error)
      else onOk?.()
    })
  }
  return { error, pending, run }
}

function InlineError({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-sm text-red-700 dark:text-red-400">
      {error}
    </p>
  ) : null
}

/** Bouton Désactiver / Réactiver un compte (client, boutique ou livreur). */
export function AccountToggle({ profileId, active, label }: { profileId: string; active: boolean; label: string }) {
  const { error, pending, run } = useAction()
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (active && !window.confirm(`Désactiver ${label} ? Le compte ne pourra plus rien faire.`)) return
          run(() => setAccountActive(profileId, !active))
        }}
        className={secondaryButton}
      >
        {pending ? '…' : active ? 'Désactiver' : 'Réactiver'}
      </button>
      <InlineError error={error} />
    </div>
  )
}

/** Débloque le code de livraison d'une commande. */
export function UnlockCodeButton({ orderId }: { orderId: string }) {
  const { error, pending, run } = useAction()
  return (
    <div className="flex flex-col gap-1">
      <button type="button" disabled={pending} onClick={() => run(() => adminUnlockDeliveryCode(orderId))} className={secondaryButton}>
        {pending ? 'Déblocage…' : 'Débloquer le code'}
      </button>
      <InlineError error={error} />
    </div>
  )
}

/** Annule une commande, avec un motif obligatoire. */
export function CancelOrderForm({ orderId }: { orderId: string }) {
  const { error, pending, run } = useAction()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${dangerButton} self-start`}>
        Annuler la commande
      </button>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm">
        Motif (visible par le client)
        <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} className={inputClass} autoFocus />
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => adminCancelOrder(orderId, reason), () => setOpen(false))}
          className={primaryButton}
        >
          {pending ? 'Annulation…' : 'Confirmer l’annulation'}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-action px-3">
          Retour
        </button>
      </div>
      <InlineError error={error} />
    </div>
  )
}

/** Prix de livraison : départ, distance, minimum, maximum. */
export function PricingForm({ initial }: { initial: Pricing }) {
  const { error, pending, run } = useAction()
  const [saved, setSaved] = useState(false)
  const [values, setValues] = useState({
    suggestedDzd: String(initial.suggestedDzd),
    minDzd: String(initial.minDzd),
    maxDzd: String(initial.maxDzd),
    includedKm: String(initial.includedKm),
    perKmDzd: String(initial.perKmDzd),
  })
  const field = (key: keyof typeof values, label: string, step = 10) => (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <input
        type="number"
        inputMode="numeric"
        step={step}
        min={0}
        value={values[key]}
        onChange={(e) => {
          setSaved(false)
          setValues((v) => ({ ...v, [key]: e.target.value }))
        }}
        className={`${inputClass} tabular-nums`}
      />
    </label>
  )
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        run(
          () =>
            updatePricing({
              suggestedDzd: Number(values.suggestedDzd),
              minDzd: Number(values.minDzd),
              maxDzd: Number(values.maxDzd),
              includedKm: Number(values.includedKm),
              perKmDzd: Number(values.perKmDzd),
            }),
          () => setSaved(true),
        )
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {field('suggestedDzd', 'Prix de départ (DA)')}
        {field('includedKm', 'Km compris dans ce prix', 1)}
        {field('perKmDzd', 'Puis, par km (DA)', 1)}
        {field('minDzd', 'Minimum (DA)')}
        {field('maxDzd', 'Maximum (DA)')}
      </div>
      <p className="text-sm text-zinc-500">
        Le prix conseillé suit la distance par la route. Le client peut proposer un autre prix, entre le minimum et le maximum.
      </p>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        {saved && <span role="status" className="text-sm text-link">Enregistré</span>}
      </div>
      {error && (
        <p role="alert" className={errorBox}>
          {error}
        </p>
      )}
    </form>
  )
}

/** Valider les documents d'un livreur, ou les refuser en disant quoi corriger. */
export function DriverReviewActions({ driverId, name }: { driverId: string; name: string }) {
  const { error, pending, run } = useAction()
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  return (
    <div className="flex flex-col gap-2">
      {rejecting ? (
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm">
            Ce que {name} doit corriger
            <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 300))} placeholder="Ex. photo du permis floue" className={inputClass} />
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => run(() => reviewDriver(driverId, false, note))} className={secondaryButton}>
              Refuser
            </button>
            <button type="button" onClick={() => setRejecting(false)} className="text-action px-3">
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={pending} onClick={() => run(() => reviewDriver(driverId, true, ''))} className={primaryButton}>
            Valider le livreur
          </button>
          <button type="button" disabled={pending} onClick={() => setRejecting(true)} className={secondaryButton}>
            Refuser…
          </button>
        </div>
      )}
      <InlineError error={error} />
    </div>
  )
}

export function ResolveReportForm({ reportId }: { reportId: string }) {
  const { error, pending, run } = useAction()
  const [note, setNote] = useState('')
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={1000}
          placeholder="Note interne (facultative)"
          aria-label="Note interne"
          className={`${inputClass} min-w-0 flex-1`}
        />
        <button type="button" disabled={pending} onClick={() => run(() => resolveReport(reportId, note))} className={primaryButton}>
          {pending ? '…' : 'Marquer traité'}
        </button>
      </div>
      <InlineError error={error} />
    </div>
  )
}
