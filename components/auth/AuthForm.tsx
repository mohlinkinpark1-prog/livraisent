'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { signIn, signUp, type AuthState } from '@/app/(auth)/actions'
import type { SignupIntent } from '@/lib/auth/validation'

const INTENTS: Array<{ value: SignupIntent; title: string; text: string }> = [
  { value: 'client', title: 'Commander', text: 'Je fais mes courses' },
  { value: 'livreur', title: 'Livrer', text: 'Je gagne de l’argent' },
  { value: 'boutique', title: 'Vendre', text: 'J’ai une boutique' },
]

const input =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base outline-none focus:border-link dark:border-zinc-700 dark:bg-zinc-900'

export function AuthForm({ mode, next, intent = 'client' }: { mode: 'login' | 'signup'; next: string; intent?: SignupIntent }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(
    mode === 'login' ? signIn : signUp,
    undefined,
  )

  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-4">
      <h1 className="text-2xl font-semibold">{mode === 'login' ? 'Connexion' : 'Créer un compte'}</h1>
      <input type="hidden" name="next" value={next} />

      {mode === 'signup' && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Je veux…</legend>
          <div className="grid grid-cols-3 gap-2">
            {INTENTS.map((i) => (
              <label
                key={i.value}
                className="flex min-h-20 cursor-pointer flex-col justify-center rounded-xl border-2 border-zinc-200 bg-white p-3 text-center transition has-checked:border-link has-checked:bg-brand-soft has-focus-visible:ring-2 has-focus-visible:ring-link dark:border-zinc-700 dark:bg-zinc-900"
              >
                <input type="radio" name="intent" value={i.value} defaultChecked={i.value === intent} className="sr-only" />
                <span className="font-semibold">{i.title}</span>
                <span className="text-xs text-zinc-500">{i.text}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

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
        <p role="status" className="rounded-lg bg-brand-soft px-3 py-2 text-sm text-link">
          {state.info}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-accent px-4 py-2 font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-60"
      >
        {pending ? 'Patientez…' : mode === 'login' ? 'Se connecter' : 'Créer mon compte'}
      </button>

      <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        {mode === 'login' ? (
          <>
            Pas encore de compte ? <Link href={`/signup?next=${encodeURIComponent(next)}`} className="text-link underline">Inscription</Link>
          </>
        ) : (
          <>
            Déjà inscrit ? <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-link underline">Connexion</Link>
          </>
        )}
      </p>
    </form>
  )
}
