'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { postLoginPath } from '@/lib/auth/roles'
import { parseSignIn, parseSignUp, safeNextPath } from '@/lib/auth/validation'
import type { Role } from '@/lib/types'
import { createServerSupabase } from '@/lib/supabase/server'

export type AuthState = { error?: string; info?: string } | undefined

const AUTH_ERRORS: Record<string, string> = {
  invalid_credentials: 'Email ou mot de passe incorrect',
  email_not_confirmed: 'Confirmez d’abord votre email (lien reçu par mail)',
  user_already_exists: 'Un compte existe déjà avec cet email',
  over_email_send_rate_limit: 'Trop de tentatives, réessayez dans quelques minutes',
  weak_password: 'Mot de passe trop faible',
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
  redirect(postLoginPath(profile?.role ?? 'client', safeNextPath(form.get('next'))))
}

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = parseSignUp(form)
  if (!parsed.ok) return { error: parsed.error }
  const { email, password, full_name, phone } = parsed.data

  const origin = (await headers()).get('origin') ?? ''
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name, phone }, // le rôle n'est jamais envoyé : il vaut toujours client
      emailRedirectTo: `${origin}/auth/callback?next=/`,
    },
  })
  if (error) return { error: authMessage(error.code) }

  if (!data.session) {
    return { info: 'Compte créé. Ouvrez le lien reçu par email pour l’activer.' }
  }
  redirect('/')
}

export async function signOut(): Promise<void> {
  const supabase = await createServerSupabase()
  await supabase.auth.signOut()
  redirect('/')
}
