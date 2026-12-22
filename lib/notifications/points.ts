import 'server-only'
import { after } from 'next/server'
import { formatDzd } from '@/lib/money'
import { sendPushToUser, sendPushToUsers } from '@/lib/notifications/send'
import { createAdminClient } from '@/lib/supabase/admin'

/** Envoi après la réponse ; hors requête (tests), rien. */
function later(send: () => Promise<void>): void {
  try {
    after(send)
  } catch {
    // hors requête : pas de notification
  }
}

/** Prévient les admins qu'une recharge attend leur confirmation. */
export function notifyRechargeRequested(amountDzd: number): void {
  later(async () => {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return
    const { data } = await createAdminClient().from('profiles').select('id').eq('role', 'admin').eq('is_active', true)
    await sendPushToUsers((data ?? []).map((a) => a.id as string), {
      title: 'Recharge à confirmer',
      body: `${formatDzd(amountDzd)} : vérifiez l’argent reçu`,
      url: '/admin/points',
    })
  })
}

export type ReviewedRecharge = { user_id: string; points: number; status: string; note: string | null }

/** Prévient la boutique ou le livreur de la réponse à sa demande. */
export function notifyRechargeReviewed(r: ReviewedRecharge): void {
  later(async () => {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return
    const { data } = await createAdminClient().from('profiles').select('role').eq('id', r.user_id).maybeSingle<{ role: string }>()
    const url = data?.role === 'livreur' ? '/livreur/points' : '/boutique/points'
    await sendPushToUser(
      r.user_id,
      r.status === 'approved'
        ? { title: 'Recharge confirmée', body: `${r.points} points ajoutés à votre compte`, url }
        : { title: 'Recharge refusée', body: r.note ? `Motif : ${r.note}` : 'Contactez l’équipe Wassalli', url },
    )
  })
}
