'use client'

import { useActionState } from 'react'
import { continueAsGuest, type AuthState } from '@/app/(auth)/actions'
import { useT } from '@/components/i18n/LocaleProvider'

const input =
  'w-full border bg-white px-4 py-2 text-base dark:bg-zinc-900'

/** « Commander sans compte » : nom + téléphone, puis on revient à la commande. */
export function GuestForm({ next }: { next: string }) {
  const t = useT()
  const [state, action, pending] = useActionState<AuthState, FormData>(continueAsGuest, undefined)

  return (
    <form action={action} className="card flex w-full max-w-md flex-col gap-4 p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold">{t('Commander sans compte')}</h2>
        <p className="text-sm text-zinc-500">{t('Juste votre nom et votre numéro, pour que le livreur puisse vous joindre.')}</p>
      </div>
      <input type="hidden" name="next" value={next} />
      <label className="flex flex-col gap-1 text-sm">
        {t('Votre nom')}
        <input name="full_name" required autoComplete="name" className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t('Téléphone')}
        <input name="phone" type="tel" required inputMode="tel" placeholder="0555123456" autoComplete="tel" className={input} />
      </label>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {t(state.error)}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="btn-ghost"
      >
        {pending ? t('Patientez…') : t('Continuer en invité')}
      </button>
    </form>
  )
}
