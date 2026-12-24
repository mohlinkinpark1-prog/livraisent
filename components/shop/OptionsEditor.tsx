'use client'

import { Plus, X } from 'lucide-react'
import { useState, useTransition } from 'react'
import { setProductOptions } from '@/app/actions/shop'
import { useT } from '@/components/i18n/LocaleProvider'
import type { MyProduct } from '@/lib/queries/boutique'
import type { OptionGroup } from '@/lib/shop/options'
import { errorBox, inputClass, primaryButton, secondaryButton } from './boutique-ui'

/** Prix gardé en texte pendant la saisie. */
type Draft = { name: string; multiple: boolean; choices: Array<{ name: string; price: string }> }
const EMPTY_CHOICE = { name: '', price: '' }

/** Tailles, couleurs et suppléments d'un produit. */
export function OptionsEditor({ product, onDone }: { product: MyProduct; onDone: () => void }) {
  const t = useT()
  const [groups, setGroups] = useState<Draft[]>(
    (product.options ?? []).map((g) => ({ ...g, choices: g.choices.map((c) => ({ name: c.name, price: c.price_dzd ? String(c.price_dzd) : '' })) })),
  )
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const setGroup = (i: number, patch: Partial<Draft>) => setGroups(groups.map((g, j) => (j === i ? { ...g, ...patch } : g)))
  const setChoice = (i: number, k: number, patch: Partial<Draft['choices'][number]>) =>
    setGroup(i, { choices: groups[i].choices.map((c, j) => (j === k ? { ...c, ...patch } : c)) })

  function save() {
    setError(null)
    const options: OptionGroup[] = groups.map((g) => ({
      name: g.name,
      multiple: g.multiple,
      // Une ligne laissée vide ne compte pas
      choices: g.choices.filter((c) => c.name.trim() || c.price.trim()).map((c) => ({ name: c.name, price_dzd: Number(c.price) })),
    }))
    startTransition(async () => {
      const res = await setProductOptions(product.id, options)
      if (res.error) setError(res.error)
      else onDone()
    })
  }

  return (
    <div className="neu-inset flex flex-col gap-4 rounded-xl p-3 text-sm">
      <p className="text-zinc-600 dark:text-zinc-400">{t('Le client choisit avant d’ajouter au panier. Le supplément s’ajoute au prix du produit.')}</p>
      {groups.map((g, i) => (
        <fieldset key={i} className="flex flex-col gap-2 border-b border-zinc-300 pb-4 dark:border-zinc-700">
          <div className="flex items-end gap-2">
            <label className="flex flex-1 flex-col gap-1">
              {t('Nom du choix')}
              <input value={g.name} onChange={(e) => setGroup(i, { name: e.target.value })} maxLength={40} placeholder={t('Ex. Taille')} className={inputClass} />
            </label>
            <button type="button" onClick={() => setGroups(groups.filter((_, j) => j !== i))} className={secondaryButton}>
              {t('Supprimer')}
            </button>
          </div>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={g.multiple} onChange={(e) => setGroup(i, { multiple: e.target.checked })} />
            {t('Facultatif, plusieurs réponses possibles (suppléments)')}
          </label>
          {g.choices.map((c, k) => (
            <div key={k} className="grid grid-cols-[minmax(0,1fr)_6rem_2.25rem] items-center gap-2">
              <input
                value={c.name}
                onChange={(e) => setChoice(i, k, { name: e.target.value })}
                maxLength={40}
                aria-label={t('Réponse {n}', { n: k + 1 })}
                placeholder={t('Ex. M')}
                className={inputClass}
              />
              <input
                value={c.price}
                onChange={(e) => setChoice(i, k, { price: e.target.value })}
                inputMode="numeric"
                aria-label={t('Supplément {n} (DA)', { n: k + 1 })}
                placeholder="+ 0 DA"
                className={inputClass}
              />
              <button type="button" aria-label={t('Retirer')} onClick={() => setGroup(i, { choices: g.choices.filter((_, j) => j !== k) })} className="grid h-11 place-items-center">
                <X aria-hidden className="h-4 w-4" />
              </button>
            </div>
          ))}
          {g.choices.length < 20 && (
            <button type="button" onClick={() => setGroup(i, { choices: [...g.choices, EMPTY_CHOICE] })} className={`${secondaryButton} self-start`}>
              <Plus aria-hidden className="h-4 w-4" />
              {t('Ajouter une réponse')}
            </button>
          )}
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-2">
        {groups.length < 5 && (
          <button type="button" onClick={() => setGroups([...groups, { name: '', multiple: false, choices: [EMPTY_CHOICE, EMPTY_CHOICE] }])} className={secondaryButton}>
            <Plus aria-hidden className="h-4 w-4" />
            {t('Ajouter un choix')}
          </button>
        )}
        <button type="button" disabled={pending} onClick={save} className={primaryButton}>
          {pending ? t('Enregistrement…') : t('Enregistrer les choix')}
        </button>
        <button type="button" disabled={pending} onClick={onDone} className={secondaryButton}>
          {t('Annuler')}
        </button>
      </div>
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
    </div>
  )
}
