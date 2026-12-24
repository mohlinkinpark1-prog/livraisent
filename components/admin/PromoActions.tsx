'use client'

import { useState } from 'react'
import { createPromo, setPromoActive } from '@/app/actions/promo'
import { useAction } from '@/components/admin/AdminActions'
import { errorBox, inputClass, primaryButton, secondaryButton } from '@/components/shop/boutique-ui'
import { formatDzd } from '@/lib/money'

const EMPTY = { code: '', discountDzd: '100', maxUses: '50', firstOrderOnly: true, lastDay: '' }

export function PromoForm() {
  const { error, pending, run } = useAction()
  const [v, setV] = useState(EMPTY)
  const cost = Number(v.discountDzd) * Number(v.maxUses)
  return (
    <form
      className="card flex flex-col gap-3 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        run(
          () =>
            createPromo({
              code: v.code,
              discountDzd: Number(v.discountDzd),
              maxUses: Number(v.maxUses),
              firstOrderOnly: v.firstOrderOnly,
              lastDay: v.lastDay || undefined,
            }),
          () => setV(EMPTY),
        )
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          Code
          <input value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })} placeholder="BIENVENUE" maxLength={20} required className={`${inputClass} uppercase`} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Réduction sur la livraison (DA)
          <input type="number" inputMode="numeric" min={10} max={5000} step={10} value={v.discountDzd} onChange={(e) => setV({ ...v, discountDzd: e.target.value })} required className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Nombre d’utilisations maximum
          <input type="number" inputMode="numeric" min={1} max={100000} value={v.maxUses} onChange={(e) => setV({ ...v, maxUses: e.target.value })} required className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Dernier jour (facultatif)
          <input type="date" value={v.lastDay} onChange={(e) => setV({ ...v, lastDay: e.target.value })} className={inputClass} />
        </label>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={v.firstOrderOnly} onChange={(e) => setV({ ...v, firstOrderOnly: e.target.checked })} className="h-5 w-5" />
        Seulement pour la première commande
      </label>
      {Number.isInteger(cost) && cost > 0 && (
        <p className="text-sm text-zinc-500">
          Au plus {formatDzd(cost)} de réductions, rendues aux livreurs en points ({cost / 10} points).
        </p>
      )}
      {error && (
        <p role="alert" className={errorBox}>
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${primaryButton} min-h-11`}>
        {pending ? 'Création…' : 'Créer le code'}
      </button>
    </form>
  )
}

export function PromoToggle({ id, active }: { id: string; active: boolean }) {
  const { error, pending, run } = useAction()
  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" disabled={pending} onClick={() => run(() => setPromoActive(id, !active))} className={secondaryButton}>
        {pending ? '…' : active ? 'Arrêter' : 'Relancer'}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}
