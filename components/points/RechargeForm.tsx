'use client'

import { useState, useTransition } from 'react'
import { cancelRecharge, requestRecharge } from '@/app/actions/points'
import { useT } from '@/components/i18n/LocaleProvider'
import { errorBox, inputClass, primaryButton, secondaryButton } from '@/components/shop/boutique-ui'
import CONTACT from '@/lib/contact.json'
import { formatDzd } from '@/lib/money'
import type { PointsPack } from '@/lib/points'
import type { RechargeRequest } from '@/lib/queries/points'

function WhatsAppLink() {
  const t = useT()
  return (
    <a href={`https://wa.me/${CONTACT.whatsapp}`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center self-start text-sm text-link underline">
      {t('Une question ? WhatsApp :')}&nbsp;<bdi dir="ltr">{CONTACT.affichage}</bdi>
    </a>
  )
}

/** Choisir une recharge et dire comment on l'a payée ; l'admin confirme ensuite. */
export function RechargeForm({ packs, paymentInfo, last }: { packs: PointsPack[]; paymentInfo: string; last: RechargeRequest | null }) {
  const t = useT()
  const [amount, setAmount] = useState<number | null>(null)
  const [method, setMethod] = useState<'baridimob' | 'especes'>('baridimob')
  const [reference, setReference] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function run(action: () => Promise<{ error?: string }>, onOk?: () => void) {
    setError(null)
    startTransition(async () => {
      const r = await action()
      if (r.error) setError(r.error)
      else onOk?.()
    })
  }
  const alert = error && (
    <p role="alert" className={errorBox}>
      {t(error)}
    </p>
  )

  if (last?.status === 'pending') {
    return (
      <section className="card flex flex-col gap-3 p-4">
        <h2 className="font-medium">{t('Recharge en attente')}</h2>
        <p role="status" className="text-sm">
          {t('{amount} pour {n} points. L’équipe Wassalli vérifie votre paiement, puis ajoute les points.', {
            amount: formatDzd(last.amount_dzd, t),
            n: last.points,
          })}
        </p>
        <button type="button" disabled={pending} onClick={() => run(cancelRecharge)} className={`${secondaryButton} min-h-11 self-start`}>
          {t('Annuler ma demande')}
        </button>
        <WhatsAppLink />
        {alert}
      </section>
    )
  }

  return (
    <form
      className="card flex flex-col gap-4 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (amount === null) return setError('Choisissez une recharge de la liste')
        run(() => requestRecharge({ amountDzd: amount, method, reference }), () => {
          setAmount(null)
          setReference('')
        })
      }}
    >
      <h2 className="font-medium">{t('Recharger mes points')}</h2>
      {last?.status === 'rejected' && (
        <p className={errorBox}>
          {t('Votre dernière demande a été refusée.')} {last.note && <>{t('Motif :')} <bdi>{last.note}</bdi></>}
        </p>
      )}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-zinc-500">{t('1. Choisissez un montant')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {packs.map((p) => (
            <label
              key={p.amount_dzd}
              className={`flex cursor-pointer flex-col rounded-xl border-2 p-3 has-focus-visible:outline-2 ${
                amount === p.amount_dzd ? 'border-link bg-brand-soft' : 'border-zinc-200 dark:border-zinc-800'
              }`}
            >
              <input type="radio" name="amount" className="sr-only" checked={amount === p.amount_dzd} onChange={() => setAmount(p.amount_dzd)} />
              <span className="font-semibold tabular-nums">{t('{n} points', { n: p.points })}</span>
              <span className="text-sm tabular-nums text-zinc-600 dark:text-zinc-400">{formatDzd(p.amount_dzd, t)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="mb-2 text-zinc-500">{t('2. Payez')}</legend>
        <p className="whitespace-pre-wrap rounded-lg bg-brand-soft px-3 py-2">
          {paymentInfo ? <bdi>{paymentInfo}</bdi> : t('Contactez l’équipe Wassalli pour savoir où payer.')}
        </p>
        <WhatsAppLink />
        <div className="flex flex-wrap gap-4">
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" name="method" checked={method === 'baridimob'} onChange={() => setMethod('baridimob')} />
            BaridiMob
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" name="method" checked={method === 'especes'} onChange={() => setMethod('especes')} />
            {t('Espèces')}
          </label>
        </div>
      </fieldset>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-zinc-500">
          {method === 'baridimob' ? t('3. Référence du paiement BaridiMob') : t('3. À qui avez-vous remis l’argent ? (facultatif)')}
        </span>
        <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} required={method === 'baridimob'} className={inputClass} />
      </label>
      {alert}
      <button type="submit" disabled={pending} className={`${primaryButton} min-h-12`}>
        {pending ? t('Envoi…') : t('J’ai payé, envoyer ma demande')}
      </button>
    </form>
  )
}
