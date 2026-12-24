import 'server-only'
import type { createAdminClient } from '@/lib/supabase/admin'
import { sendText } from '@/lib/whatsapp-send'
import { asksPassword, localMobile } from '@/lib/whatsapp-webhook'

const DAY = 24 * 60 * 60 * 1000
/** Par numéro et par jour : au-delà, l'admin regarde. */
const MAX_PER_DAY = 3

const NO_ACCOUNT = 'Aucun compte Wassalli avec ce numéro. Expliquez-nous votre problème ici, nous allons vous aider.\n\nلا يوجد حساب في وصّلي بهذا الرقم. اشرح لنا مشكلتك هنا وسنساعدك.'

function linkText(email: string, url: string): string {
  return `Compte ${email}\nChoisissez votre nouveau mot de passe ici. Ne partagez ce lien avec personne :\n${url}\n\nاختر كلمة المرور الجديدة من هذا الرابط، ولا تشاركه مع أحد.`
}

/**
 * Envoie le lien de nouveau mot de passe au numéro du compte, garanti par WhatsApp.
 * Vrai si tout est réglé ; faux si l'admin doit s'en occuper. Jamais pour un admin.
 */
export async function sendPasswordLinks(admin: ReturnType<typeof createAdminClient>, phone: string, origin: string): Promise<boolean> {
  const local = localMobile(phone)
  if (!local) return false
  const { data: recent, error } = await admin
    .from('whatsapp_messages')
    .select('body')
    .eq('phone', phone)
    .eq('outgoing', false)
    .gte('sent_at', new Date(Date.now() - DAY).toISOString())
    .limit(50)
  if (error || (recent ?? []).filter((m) => asksPassword(m.body as string)).length > MAX_PER_DAY) return false

  const { data: profiles, error: failed } = await admin.from('profiles').select('id').eq('phone', local).eq('is_active', true).neq('role', 'admin').limit(20)
  if (failed) return false
  let accounts = 0
  let sent = 0
  for (const { id } of profiles ?? []) {
    const { data: found } = await admin.auth.admin.getUserById(id as string)
    const email = found?.user?.email
    if (!email) continue // invité : pas de mot de passe
    accounts++
    const { data: link } = await admin.auth.admin.generateLink({ type: 'recovery', email })
    const token = link?.properties?.hashed_token
    if (token && (await sendText(phone, linkText(email, `${origin}/nouveau-mot-de-passe?token=${encodeURIComponent(token)}`)))) sent++
  }
  if (!accounts) await sendText(phone, NO_ACCOUNT)
  return accounts > 0 && sent === accounts
}
