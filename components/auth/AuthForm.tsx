'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { signIn, signUp, type AuthState } from '@/app/(auth)/actions'

const input =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900'

export function AuthForm({ mode, next }: { mode: 'login' | 'signup'; next: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(
    mode === 'login' ? signIn : signUp,
    undefined,
  )

  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-4">
      <h1 className="text-2xl font-semibold">{mode === 'login' ? 'Connexion' : 'Créer un compte'}</h1>
      <input type="hidden" name="next" value={next} />

      {mode === 'signup' && (
        <label className="flex flex-col gap-1 text-sm">
          Nom complet
          <input name="full_name" required autoComplete="name" className={input} />
        </label>
      )}
      <label className="flex flex-col gap-1 text-sm">
        Email
        <input name="email" type="email" required autoComplete="email" className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Mot de passe
        <input
          name="password"
          type="password"
          required
          minLength={mode === 'signup' ? 8 : undefined}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          className={input}
        />
      </label>
      {mode === 'signup' && (
        <label className="flex flex-col gap-1 text-sm">
          Téléphone (facultatif)
          <input name="phone" type="tel" inputMode="tel" placeholder="0555123456" autoComplete="tel" className={input} />
        </label>
      )}

      {state?.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {state.error}
        </p>
      )}
      {state?.info && (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          {state.info}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
      >
        {pending ? 'Patientez…' : mode === 'login' ? 'Se connecter' : 'Créer mon compte'}
      </button>

      <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        {mode === 'login' ? (
          <>
            Pas encore de compte ? <Link href={`/signup?next=${encodeURIComponent(next)}`} className="text-emerald-700 underline">Inscription</Link>
          </>
        ) : (
          <>
            Déjà inscrit ? <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-emerald-700 underline">Connexion</Link>
          </>
        )}
      </p>
    </form>
  )
}
