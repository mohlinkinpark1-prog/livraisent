'use client'

import { useState } from 'react'
import { deleteMyAccount } from '@/app/actions/account'
import { adminDeleteAccount } from '@/app/actions/admin'
import { useAction } from '@/components/admin/AdminActions'
import { useT } from '@/components/i18n/LocaleProvider'
import { errorBox, inputClass, secondaryButton } from '@/components/shop/boutique-ui'

/** Suppression définitive : il faut écrire le mot demandé. `accountId` : l'admin supprime ce compte. */
export function DeleteAccount({ accountId }: { accountId?: string }) {
  const t = useT()
  const { error, pending, run } = useAction()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const word = t('SUPPRIMER')
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${secondaryButton} min-h-11 self-start text-red-700 dark:text-red-400`}>
        {t('Supprimer le compte…')}
      </button>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        {t('C’est définitif. Le nom, le téléphone, l’e-mail et les documents sont effacés. Les points restants sont perdus. Les commandes passées restent, sans le nom.')}
      </p>
      <label className="flex flex-col gap-1 text-sm">
        {t('Écrivez {word} pour confirmer', { word })}
        <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className={inputClass} />
      </label>
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending || typed.trim().toUpperCase() !== word}
          onClick={() => run(() => (accountId ? adminDeleteAccount(accountId) : deleteMyAccount()))}
          className="min-h-11 rounded-lg bg-red-700 px-4 py-2 font-medium text-white hover:bg-red-800 disabled:opacity-50"
        >
          {pending ? t('Suppression…') : t('Supprimer pour toujours')}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="px-3 text-sm underline">
          {t('Annuler')}
        </button>
      </div>
    </div>
  )
}
