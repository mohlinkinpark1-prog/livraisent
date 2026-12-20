import 'server-only'
import { sendNotification, setVapidDetails } from 'web-push'
import { createAdminClient } from '@/lib/supabase/admin'

export type PushPayload = { title: string; body: string; url?: string }

type Subscription = { id: string; endpoint: string; keys: { p256dh: string; auth: string } }

function vapid() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  const subject = process.env.VAPID_SUBJECT || 'mailto:contact@livraisent.dz'
  if (!publicKey || !privateKey || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null
  return { publicKey, privateKey, subject }
}

/**
 * Envoie une notification à tous les appareils des personnes données.
 * Ne lève jamais : une notification ratée ne doit pas faire échouer l'action
 * (accepter, livrer…). Les abonnements expirés (404/410) sont supprimés.
 * Sans clés VAPID ou service role, ne fait rien.
 */
export async function sendPushToUsers(userIds: string[], payload: PushPayload): Promise<void> {
  const ids = [...new Set(userIds.filter(Boolean))]
  const keys = vapid()
  if (ids.length === 0 || !keys) return

  try {
    setVapidDetails(keys.subject, keys.publicKey, keys.privateKey)
    const admin = createAdminClient()
    const { data, error } = await admin.from('push_subscriptions').select('id, endpoint, keys').in('user_id', ids)
    if (error || !data?.length) return

    const body = JSON.stringify(payload)
    const expired: string[] = []
    await Promise.all(
      (data as Subscription[]).map(async (sub) => {
        try {
          await sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, body, { TTL: 60 * 60 })
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode
          if (status === 404 || status === 410) expired.push(sub.id)
          else console.error(`[push] envoi refusé (${status ?? 'réseau'})`)
        }
      }),
    )
    if (expired.length > 0) await admin.from('push_subscriptions').delete().in('id', expired)
  } catch (e) {
    console.error('Notification push non envoyée', e)
  }
}

export async function sendPushToUser(userId: string, payload: PushPayload): Promise<void> {
  return sendPushToUsers([userId], payload)
}
