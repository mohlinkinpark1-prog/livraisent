'use client'

import { useActionState } from 'react'
import { continueAsGuest, type AuthState } from '@/app/(auth)/actions'

const input =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base outline-none focus:border-link dark:border-zinc-700 dark:bg-zinc-900'

/** « Commander sans compte » : nom + téléphone, puis on revient à la commande. */
export function GuestForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(continueAsGuest, undefined)

  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <div>
        <h2 className="text-lg font-semibold">Commander sans compte</h2>
        <p className="text-sm text-zinc-500">Juste votre nom et votre numéro, pour que le livreur puisse vous joindre.</p>
      </div>
      <input type="hidden" name="next" value={next} />
      <label className="flex flex-col gap-1 text-sm">
        Votre nom
        <input name="full_name" required autoComplete="name" className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Téléphone
        <input name="phone" type="tel" required inputMode="tel" placeholder="0555123456" autoComplete="tel" className={input} />
      </label>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-lg border-2 border-link px-4 font-medium text-link hover:bg-brand-soft disabled:opacity-60"
      >
        {pending ? 'Patientez…' : 'Continuer en invité'}
      </button>
    </form>
  )
}
