'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import type { Repeat } from '@/lib/recurring'
import { createServerSupabase } from '@/lib/supabase/server'

type Result = { error?: string }

const FAILED = 'Action impossible pour le moment, réessayez'
const id = z.uuid({ error: 'Commande introuvable' })
const repeat = z.object({
  days: z.array(z.int().min(1).max(7)).min(1, { error: 'Choisissez au moins un jour' }).max(7),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: 'Choisissez l’heure' }),
})

async function call(fn: string, args: Record<string, unknown>): Promise<Result> {
  const supabase = await createServerSupabase()
  const { error } = await supabase.rpc(fn, args)
  if (error) return { error: error.code === 'P0001' ? error.message : FAILED }
  revalidatePath('/orders')
  return {}
}

/** Répète une commande déjà passée, aux jours et à l'heure choisis. */
export async function repeatOrder(orderId: string, input: Repeat): Promise<Result> {
  const parsed = z.object({ id, repeat }).safeParse({ id: orderId, repeat: input })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? FAILED }
  return call('repeat_order', { p_order_id: parsed.data.id, p_days: parsed.data.repeat.days, p_time: parsed.data.repeat.time })
}

/** Change les jours et l'heure, met en pause ou reprend. */
export async function updateRecurring(recurringId: string, input: Repeat, active: boolean): Promise<Result> {
  const parsed = z.object({ id, repeat }).safeParse({ id: recurringId, repeat: input })
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? FAILED }
  return call('update_recurring_order', { p_id: parsed.data.id, p_days: parsed.data.repeat.days, p_time: parsed.data.repeat.time, p_active: active === true })
}

export async function deleteRecurring(recurringId: string): Promise<Result> {
  if (!id.safeParse(recurringId).success) return { error: 'Commande introuvable' }
  const supabase = await createServerSupabase()
  const { error } = await supabase.from('recurring_orders').delete().eq('id', recurringId)
  if (error) return { error: FAILED }
  revalidatePath('/orders')
  return {}
}
