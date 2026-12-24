'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createServerSupabase } from '@/lib/supabase/server'

const FAILED = 'Action impossible pour le moment, réessayez'

/** Appelle une fonction de la base ; elle vérifie elle-même les droits (client ou admin). */
async function call<T>(fn: string, params: Record<string, unknown>): Promise<{ data: T } | { error: string }> {
  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return { error: 'Connectez-vous' }
  const { data, error } = await supabase.rpc(fn, params)
  if (error) return { error: error.code === 'P0001' ? error.message : FAILED }
  return { data: data as T }
}

/** Réduction (DA) du code tapé par le client, ou pourquoi il ne marche pas. */
export async function checkPromoCode(code: string): Promise<{ discountDzd: number } | { error: string }> {
  if (typeof code !== 'string' || !code.trim() || code.length > 40) return { error: 'Code promo inconnu' }
  const r = await call<number>('check_promo_code', { p_code: code })
  return 'error' in r ? r : { discountDzd: r.data }
}

const promoSchema = z.object({
  code: z.string().trim().min(1, { error: 'Indiquez le code' }).max(40, { error: 'Code trop long' }),
  discountDzd: z.int({ error: 'Réduction invalide' }),
  maxUses: z.int({ error: 'Nombre d’utilisations invalide' }),
  firstOrderOnly: z.boolean(),
  /** Dernier jour du code (AAAA-MM-JJ), compris. */
  lastDay: z.iso.date({ error: 'Date invalide' }).optional(),
})

export async function createPromo(input: z.input<typeof promoSchema>): Promise<{ error?: string }> {
  const parsed = promoSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Code invalide' }
  const p = parsed.data
  const r = await call('admin_create_promo', {
    p_code: p.code,
    p_discount_dzd: p.discountDzd,
    p_max_uses: p.maxUses,
    p_first_order_only: p.firstOrderOnly,
    p_expires_at: p.lastDay ? `${p.lastDay}T23:59:59+01:00` : null, // heure d'Alger
  })
  if ('error' in r) return r
  revalidatePath('/admin/promos')
  return {}
}

export async function setPromoActive(id: string, active: boolean): Promise<{ error?: string }> {
  if (!z.uuid().safeParse(id).success || typeof active !== 'boolean') return { error: 'Code promo inconnu' }
  const r = await call('admin_set_promo_active', { p_id: id, p_active: active })
  if ('error' in r) return r
  revalidatePath('/admin/promos')
  return {}
}
