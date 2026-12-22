'use client'

import { useState, useTransition } from 'react'
import { adjustPoints, extendTrial, rechargePoints, reviewRecharge, setPaymentInfo } from '@/app/actions/admin'
import { errorBox, inputClass, primaryButton, secondaryButton } from '@/components/shop/boutique-ui'
import { formatDzd } from '@/lib/money'
import type { PointsPack } from '@/lib/points'

function useAction() {
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const run = (fn: () => Promise<{ error?: string }>, ok?: string, onOk?: () => void) => {
    setError(null)
    setDone(null)
    startTransition(async () => {
      const r = await fn()
      if (r.error) return setError(r.error)
      if (ok) setDone(ok)
      onOk?.()
    })
  }
  const status = (
    <>
      {error && <p role="alert" className={errorBox}>{error}</p>}
      {done && <p role="status" className="text-sm text-link">{done}</p>}
    </>
  )
  return { pending, run, status }
}

/** Confirmer une recharge (argent vérifié) ou la refuser avec un motif. */
export function RechargeReview({ requestId, amountDzd, name }: { requestId: string; amountDzd: number; name: string }) {
  const { pending, run, status } = useAction()
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  return (
    <div className="flex flex-col gap-2">
      {rejecting ? (
        <>
          <label className="flex flex-col gap-1 text-sm">
            Motif du refus (visible par {name})
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={inputClass} autoFocus />
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => run(() => reviewRecharge(requestId, false, note))} className={secondaryButton}>
              Confirmer le refus
            </button>
            <button type="button" onClick={() => setRejecting(false)} className="px-3 text-sm underline">
              Retour
            </button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(`Avez-vous bien reçu ${formatDzd(amountDzd)} de ${name} ?`)) return
              run(() => reviewRecharge(requestId, true, ''))
            }}
            className={primaryButton}
          >
            Argent reçu, ajouter les points
          </button>
          <button type="button" disabled={pending} onClick={() => setRejecting(true)} className={secondaryButton}>
            Refuser…
          </button>
        </div>
      )}
      {status}
    </div>
  )
}

/** Recharge en main propre, correction du solde et prolongation de l'essai. */
export function PointsAccountActions({ userId, name, packs }: { userId: string; name: string; packs: PointsPack[] }) {
  const { pending, run, status } = useAction()
  const [amount, setAmount] = useState(packs[0]?.amount_dzd ?? 0)
  const [points, setPoints] = useState('')
  const [note, setNote] = useState('')
  const [days, setDays] = useState('30')
  return (
    <details>
      <summary className="min-h-11 cursor-pointer py-2 text-sm text-link underline">Recharger ou corriger</summary>
      <div className="flex flex-col gap-4 pt-2">
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm">
            Recharge payée en main propre
            <select value={amount} onChange={(e) => setAmount(Number(e.target.value))} className={inputClass}>
              {packs.map((p) => (
                <option key={p.amount_dzd} value={p.amount_dzd}>
                  {formatDzd(p.amount_dzd)} : {p.points} points
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(`Ajouter la recharge de ${formatDzd(amount)} à ${name} ?`)) return
              run(() => rechargePoints(userId, amount, 'Payée en main propre'), 'Points ajoutés')
            }}
            className={primaryButton}
          >
            Ajouter
          </button>
        </div>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            run(() => extendTrial(userId, Number(days)), 'Essai prolongé')
          }}
        >
          <label className="flex w-40 flex-col gap-1 text-sm">
            Prolonger l’essai (jours)
            <input type="number" inputMode="numeric" min={1} max={90} value={days} onChange={(e) => setDays(e.target.value)} className={inputClass} />
          </label>
          <button type="submit" disabled={pending} className={secondaryButton}>
            Prolonger
          </button>
        </form>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            run(() => adjustPoints(userId, Number(points), note), 'Solde corrigé', () => {
              setPoints('')
              setNote('')
            })
          }}
        >
          <label className="flex w-40 flex-col gap-1 text-sm">
            Correction (ex. 20 ou -20)
            <input type="number" value={points} onChange={(e) => setPoints(e.target.value)} className={inputClass} />
          </label>
          <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm">
            Motif (visible par la personne)
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={inputClass} />
          </label>
          <button type="submit" disabled={pending} className={secondaryButton}>
            Corriger
          </button>
        </form>
        {status}
      </div>
    </details>
  )
}

/** Texte « où payer » affiché sur la page de recharge. */
export function PaymentInfoForm({ initial }: { initial: string }) {
  const { pending, run, status } = useAction()
  const [text, setText] = useState(initial)
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => setPaymentInfo(text), 'Enregistré')
      }}
    >
      <label className="flex flex-col gap-1 text-sm">
        Texte affiché aux boutiques et aux livreurs : RIP BaridiMob, nom du titulaire, téléphone
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={500} rows={4} className={inputClass} />
      </label>
      <button type="submit" disabled={pending} className={`${primaryButton} self-start`}>
        {pending ? 'Enregistrement…' : 'Enregistrer'}
      </button>
      {status}
    </form>
  )
}
