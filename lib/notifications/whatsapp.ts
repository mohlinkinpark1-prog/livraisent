import 'server-only'
import { after } from 'next/server'
import { sendPushToUsers } from '@/lib/notifications/send'
import { createAdminClient } from '@/lib/supabase/admin'
import type { InboxMessage } from '@/lib/whatsapp-webhook'

/** Prévient les admins qu'un client a écrit sur WhatsApp. */
export function notifyWhatsappMessage({ name, phone, body }: InboxMessage): void {
  try {
    after(async () => {
      const { data } = await createAdminClient().from('profiles').select('id').eq('role', 'admin').eq('is_active', true)
      await sendPushToUsers((data ?? []).map((a) => a.id as string), {
        title: `WhatsApp : ${name ?? (phone ? `+${phone}` : 'numéro caché')}`,
        body: body.slice(0, 140),
        url: '/admin/messages',
      })
    })
  } catch {
    // hors requête (tests) : pas de notification
  }
}
