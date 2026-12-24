'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { postLoginPath } from '@/lib/auth/roles'
import { parseGuest, parseSignIn, parseSignUp, safeNextPath, signupDestination } from '@/lib/auth/validation'
import type { Role } from '@/lib/types'
import { createServerSupabase } from '@/lib/supabase/server'

export type AuthState = { error?: string; info?: string } | undefined

const AUTH_ERRORS: Record<string, string> = {
  invalid_credentials: 'Email ou mot de passe incorrect',
  email_not_confirmed: 'Confirmez d’abord votre email (lien reçu par mail)',
  user_already_exists: 'Un compte existe déjà avec cet email',
  over_email_send_rate_limit: 'Trop de tentatives, réessayez dans quelques minutes',
  weak_password: 'Mot de passe trop faible',
  anonymous_provider_disabled: 'La commande sans compte n’est pas encore activée',
  over_request_rate_limit: 'Trop de tentatives, réessayez dans quelques minutes',
}

function authMessage(code: string | undefined): string {
  return (code && AUTH_ERRORS[code]) || 'Une erreur est survenue, réessayez'
}

export async function signIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = parseSignIn(form)
  if (!parsed.ok) return { error: parsed.error }

  const supabase = await createServerSupabase()
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data)
  if (error) return { error: authMessage(error.code) }

  // Chaque rôle arrive dans son espace (une boutique sur son tableau de bord…)
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle<{ role: Role }>()
  const role = profile?.role ?? 'client'
  const next = safeNextPath(form.get('next'))
  // Inscrit comme futur livreur / boutique mais pas encore fini : on l'y ramène
  if (role === 'client' && next === '/') redirect(signupDestination(data.user.user_metadata?.signup_intent, '/'))
  redirect(postLoginPath(role, next))
}

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = parseSignUp(form)
  if (!parsed.ok) return { error: parsed.error }
  const { email, password, full_name, phone, intent } = parsed.data
  const destination = signupDestination(intent, safeNextPath(form.get('next')))

  const origin = (await headers()).get('origin') ?? ''
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // le rôle n'est jamais envoyé : il vaut client jusqu'à l'inscription livreur / boutique
      data: { full_name, phone, signup_intent: intent },
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(destination)}`,
    },
  })
  if (error) return { error: authMessage(error.code) }

  if (!data.session) {
    return { info: 'Compte créé. Ouvrez le lien reçu par email pour l’activer.' }
  }
  redirect(destination)
}

/** `verified` : le lien a déjà servi à ouvrir la session, seul le mot de passe est à corriger. */
export type NewPasswordState = { error: string; verified?: boolean } | undefined

/** Nouveau mot de passe, avec le lien reçu sur WhatsApp. */
export async function setNewPassword(prev: NewPasswordState, form: FormData): Promise<NewPasswordState> {
  const password = form.get('password')
  const token = form.get('token')
  const verified = prev?.verified
  if (typeof password !== 'string' || password.length < 8) return { error: 'Le mot de passe doit contenir au moins 8 caractères', verified }
  const supabase = await createServerSupabase()
  if (!verified) {
    const { error } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: typeof token === 'string' ? token : '' })
    if (error) return { error: 'Ce lien n’est plus valable, demandez-en un nouveau' }
  }
  const { data, error } = await supabase.auth.updateUser({ password })
  // Même mot de passe qu'avant : la personne est connectée, rien à changer
  if (error && error.code !== 'same_password') return { error: authMessage(error.code), verified: true }
  // Quelqu'un d'autre connaissait peut-être l'ancien : fermer les autres appareils
  await supabase.auth.signOut({ scope: 'others' })
  const userId = data.user?.id ?? (await supabase.auth.getClaims()).data?.claims?.sub
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle<{ role: Role }>()
  redirect(postLoginPath(profile?.role ?? 'client', '/'))
}

/** Commander sans compte : session invitée (anonyme) avec nom et téléphone. */
export async function continueAsGuest(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = parseGuest(form)
  if (!parsed.ok) return { error: parsed.error }
  const supabase = await createServerSupabase()
  const { error } = await supabase.auth.signInAnonymously({ options: { data: parsed.data } })
  if (error) return { error: authMessage(error.code) }
  redirect(safeNextPath(form.get('next')))
}

export async function signOut(): Promise<void> {
  const supabase = await createServerSupabase()
  await supabase.auth.signOut()
  redirect('/')
}
