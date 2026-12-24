'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { setNewPassword, type NewPasswordState } from '@/app/(auth)/actions'
import { useT } from '@/components/i18n/LocaleProvider'
import { errorBox, inputClass } from '@/components/shop/boutique-ui'

export function NewPasswordForm({ token }: { token: string }) {
  const t = useT()
  const [state, action, pending] = useActionState<NewPasswordState, FormData>(setNewPassword, undefined)
  return (
    <form action={action} className="card flex w-full max-w-md flex-col gap-4 p-5 sm:p-6">
      <h1 className="text-3xl leading-tight font-bold text-balance">{t('Nouveau mot de passe')}</h1>
      <input type="hidden" name="token" value={token} />
      <label className="flex flex-col gap-1 text-sm">
        {t('Nouveau mot de passe (8 caractères minimum)')}
        <input name="password" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
      </label>
      {state?.error && (
        <p role="alert" className={errorBox}>
          {t(state.error)}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? t('Patientez…') : t('Enregistrer et me connecter')}
      </button>
      <Link href="/mot-de-passe-oublie" className="text-action self-center">
        {t('Demander un nouveau lien')}
      </Link>
    </form>
  )
}
