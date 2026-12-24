'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { signIn, signUp, type AuthState } from '@/app/(auth)/actions'
import type { SignupIntent } from '@/lib/auth/validation'
import { useT } from '@/components/i18n/LocaleProvider'

const INTENTS: Array<{ value: SignupIntent; title: string; text: string }> = [
  { value: 'client', title: 'Commander', text: 'Je fais mes courses' },
  { value: 'livreur', title: 'Livrer', text: 'Je gagne de l’argent' },
  { value: 'boutique', title: 'Vendre', text: 'J’ai une boutique' },
]

const input =
  'w-full border bg-field px-4 py-2 text-base'

export function AuthForm({ mode, next, intent = 'client' }: { mode: 'login' | 'signup'; next: string; intent?: SignupIntent }) {
  const t = useT()
  const [state, action, pending] = useActionState<AuthState, FormData>(
    mode === 'login' ? signIn : signUp,
    undefined,
  )

  return (
    <form action={action} className="card flex w-full max-w-md flex-col gap-4 p-5 sm:p-6">
      <div>
        <h1 className="text-3xl leading-tight font-bold text-balance">{mode === 'login' ? t('Bon retour') : t('Créer un compte')}</h1>
        <p className="mt-1 text-sm text-zinc-500">{mode === 'login' ? t('Connectez-vous pour continuer.') : t('C’est gratuit et ça prend une minute.')}</p>
      </div>
      <input type="hidden" name="next" value={next} />

      {mode === 'signup' && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{t('Je veux…')}</legend>
          <div className="grid grid-cols-3 gap-2">
            {INTENTS.map((i) => (
              <label
                key={i.value}
                className="flex min-h-20 cursor-pointer flex-col justify-center rounded-2xl border border-field-line p-2 text-center transition has-checked:border-brand has-checked:bg-brand has-checked:text-brand-fg has-checked:[&_span]:text-brand-fg has-focus-visible:ring-2 has-focus-visible:ring-link"
              >
                <input type="radio" name="intent" value={i.value} defaultChecked={i.value === intent} className="sr-only" />
                <span className="text-sm font-semibold sm:text-base">{t(i.title)}</span>
                <span className="text-xs leading-tight text-zinc-500">{t(i.text)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {mode === 'signup' && (
        <label className="flex flex-col gap-1 text-sm">
          {t('Nom complet')}
          <input name="full_name" required autoComplete="name" className={input} />
        </label>
      )}
      <label className="flex flex-col gap-1 text-sm">
        {t('Email')}
        <input name="email" type="email" required autoComplete="email" className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t('Mot de passe')}
        <input
          name="password"
          type="password"
          required
          minLength={mode === 'signup' ? 8 : undefined}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          className={input}
        />
      </label>
      {mode === 'login' && (
        <Link href="/mot-de-passe-oublie" className="text-action -my-2 self-start">
          {t('Mot de passe oublié ?')}
        </Link>
      )}
      {mode === 'signup' && (
        <label className="flex flex-col gap-1 text-sm">
          {t('Téléphone (facultatif)')}
          <input name="phone" type="tel" inputMode="tel" placeholder="0555123456" autoComplete="tel" className={input} />
        </label>
      )}

      {state?.error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {t(state.error)}
        </p>
      )}
      {state?.info && (
        <p role="status" className="rounded-xl bg-brand-soft px-3 py-2 text-sm text-link">
          {t(state.info)}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="btn-primary"
      >
        {pending ? t('Patientez…') : mode === 'login' ? t('Se connecter') : t('Créer mon compte')}
      </button>

      <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        {mode === 'login' ? (
          <>
            {t('Pas encore de compte ?')} <Link href={`/signup?next=${encodeURIComponent(next)}`} className="text-link underline">{t('Inscription')}</Link>
          </>
        ) : (
          <>
            {t('Déjà inscrit ?')} <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-link underline">{t('Connexion')}</Link>
          </>
        )}
      </p>
    </form>
  )
}
