'use client'

import { changeMyPassword } from '@/app/actions/account'
import { SaveForm } from '@/components/account/SaveForm'
import { useT } from '@/components/i18n/LocaleProvider'
import { inputClass } from '@/components/shop/boutique-ui'

export function PasswordForm() {
  const t = useT()
  return (
    <SaveForm
      label="Changer le mot de passe"
      resetOnSave
      onSave={(form) => changeMyPassword(String(form.get('current') ?? ''), String(form.get('next') ?? ''))}
    >
      <label className="flex flex-col gap-1 text-sm">
        {t('Mot de passe actuel')}
        <input name="current" type="password" required autoComplete="current-password" className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t('Nouveau mot de passe (8 caractères minimum)')}
        <input name="next" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
      </label>
    </SaveForm>
  )
}
