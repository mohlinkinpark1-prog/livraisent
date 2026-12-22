'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { notifyRechargeRequested } from '@/lib/notifications/points'
import { createServerSupabase } from '@/lib/supabase/server'

type Result = { error?: string }

/** Erreurs métier levées par les fonctions Postgres (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'

const requestSchema = z
  .object({
    amountDzd: z.int({ error: 'Choisissez une recharge de la liste' }).positive({ error: 'Choisissez une recharge de la liste' }),
    method: z.enum(['baridimob', 'especes'], { error: 'Choisissez un moyen de paiement' }),
    reference: z.string().trim().max(100, { error: 'Référence trop longue (100 caractères maximum)' }),
  })
  .refine((r) => r.method !== 'baridimob' || r.reference !== '', { error: 'Indiquez la référence de votre paiement BaridiMob' })

async function call(fn: string, params?: Record<string, unknown>): Promise<Result> {
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims?.sub) return { error: 'Connectez-vous' }
  const { error } = await supabase.rpc(fn, params)
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Action impossible pour le moment, réessayez' }
  revalidatePath('/boutique', 'layout')
  revalidatePath('/livreur', 'layout')
  revalidatePath('/admin/points')
  return {}
}

/** Une boutique ou un livreur signale qu'il a payé une recharge ; l'admin confirme ensuite. */
export async function requestRecharge(input: { amountDzd: number; method: string; reference: string }): Promise<Result> {
  const parsed = requestSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Demande invalide' }
  const r = await call('request_recharge', {
    p_amount_dzd: parsed.data.amountDzd,
    p_method: parsed.data.method,
    p_reference: parsed.data.reference || null,
  })
  if (!r.error) notifyRechargeRequested(parsed.data.amountDzd)
  return r
}

/** Annule sa demande en attente (erreur de montant ou de référence). */
export async function cancelRecharge(): Promise<Result> {
  return call('cancel_recharge_request')
}
