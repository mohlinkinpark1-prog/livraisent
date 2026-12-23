'use client'

import { adminUpdateAccount } from '@/app/actions/admin'
import { updateMyProfile } from '@/app/actions/account'
import { SaveForm } from '@/components/account/SaveForm'
import { useT } from '@/components/i18n/LocaleProvider'
import { inputClass } from '@/components/shop/boutique-ui'

/** Nom et téléphone : les siens, ou ceux du compte `accountId` pour l'admin. */
export function ProfileForm({ fullName, phone, accountId }: { fullName: string; phone: string | null; accountId?: string }) {
  const t = useT()
  return (
    <SaveForm
      onSave={(form) => {
        const input = { fullName: String(form.get('full_name') ?? ''), phone: String(form.get('phone') ?? '') }
        return accountId ? adminUpdateAccount(accountId, input) : updateMyProfile(input)
      }}
    >
      <label className="flex flex-col gap-1 text-sm">
        {t('Nom complet')}
        <input name="full_name" defaultValue={fullName} required maxLength={120} autoComplete={accountId ? 'off' : 'name'} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t('Téléphone')}
        <input name="phone" type="tel" dir="ltr" defaultValue={phone ?? ''} placeholder="0555123456" autoComplete={accountId ? 'off' : 'tel'} className={`${inputClass} rtl:text-right`} />
      </label>
    </SaveForm>
  )
}
