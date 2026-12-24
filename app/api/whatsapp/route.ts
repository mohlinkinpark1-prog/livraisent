import CONTACT from '@/lib/contact.json'
import { notifyLater } from '@/lib/notifications/later'
import { notifyWhatsappMessage } from '@/lib/notifications/whatsapp'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendPasswordLinks } from '@/lib/whatsapp-password'
import { askForPhone } from '@/lib/whatsapp-send'
import { sendTracking } from '@/lib/whatsapp-tracking'
import { asksPassword, asksTracking, citedOrders, type InboxMessage, localMobile, messagesIn, refsIn, summaryOf, validSignature } from '@/lib/whatsapp-webhook'

type Admin = ReturnType<typeof createAdminClient>
const DAY = 24 * 60 * 60 * 1000

/** Une commande citée attend-elle vraiment une confirmation ? Sinon, ne rien demander. */
async function awaitsConfirmation(admin: Admin, body: string): Promise<boolean> {
  const refs = refsIn(body)
  if (!refs.length) return false
  const { data } = await admin.from('orders').select('id').eq('needs_confirmation', true).or(citedOrders(refs)).limit(1)
  return Boolean(data?.length)
}

/** Numéro partagé à notre demande : confirme la commande, ou envoie le lien ou le suivi demandé juste avant. Faux si la base est indisponible. */
async function confirmShared(admin: Admin, { userId, phone }: { userId: string; phone: string }, origin: string): Promise<boolean> {
  const { data, error } = await admin
    .from('whatsapp_messages')
    .select('id, user_id, phone, name, body, sent_at')
    .eq('user_id', userId)
    .is('handled_at', null)
    .gte('sent_at', new Date(Date.now() - DAY).toISOString())
    .order('sent_at', { ascending: false })
    .limit(20)
  if (error) return false
  const waiting = ((data ?? []) as InboxMessage[]).filter((m) => refsIn(m.body).length || asksPassword(m.body))
  if (!waiting.length) return true
  const local = localMobile(phone)
  const refs = [...new Set(waiting.flatMap((m) => refsIn(m.body)))]
  let confirmed = false
  if (local && refs.length) {
    const { data: orders, error: failed } = await admin.rpc('confirm_client_by_whatsapp', { p_phone: local, p_refs: refs })
    if (failed) return false
    for (const id of (orders ?? []) as string[]) notifyLater('client_confirmed', id)
    confirmed = Boolean((orders as string[] | null)?.length)
  }
  if (waiting.some((m) => asksPassword(m.body))) confirmed = (await sendPasswordLinks(admin, phone, origin)) || confirmed
  const tracked = waiting.filter((m) => asksTracking(m.body)).flatMap((m) => refsIn(m.body))
  if (tracked.length) confirmed = (await sendTracking(admin, phone, [...new Set(tracked)])) || confirmed
  const { error: unsaved } = await admin
    .from('whatsapp_messages')
    .update(confirmed ? { phone, handled_at: new Date().toISOString() } : { phone })
    .in('id', waiting.map((m) => m.id))
  // La commande est déjà confirmée : inutile de faire renvoyer le message par Meta
  if (unsaved) console.error('[whatsapp] numéro partagé non rangé')
  // Pas le numéro de la commande : l'admin regarde
  if (!confirmed) notifyWhatsappMessage({ ...waiting[0], phone })
  return true
}

/** Vérification demandée par Meta au moment de relier le numéro. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const token = process.env.WHATSAPP_VERIFY_TOKEN
  if (!token || params.get('hub.mode') !== 'subscribe' || params.get('hub.verify_token') !== token) {
    return new Response('Refusé', { status: 403 })
  }
  return new Response(params.get('hub.challenge') ?? '', { headers: { 'content-type': 'text/plain' } })
}

/**
 * Messages reçus sur le numéro WhatsApp de l'application : un client qui envoie
 * sa commande depuis son propre numéro est confirmé sans intervention ; les autres
 * messages attendent l'admin sur /admin/messages. Si son numéro est caché, on lui
 * demande de le partager. Mot de passe oublié ou commande
 * à suivre : la réponse part au numéro du compte.
 */
export async function POST(request: Request) {
  const secret = process.env.WHATSAPP_APP_SECRET
  if (!secret || !process.env.SUPABASE_SERVICE_ROLE_KEY) return new Response('Non configuré', { status: 503 })
  const body = await request.text()
  if (!validSignature(body, request.headers.get('x-hub-signature-256'), secret)) return new Response('Refusé', { status: 401 })

  let payload: unknown
  try {
    payload = JSON.parse(body)
  } catch {
    return new Response('Illisible', { status: 400 })
  }
  console.info(summaryOf(payload, CONTACT))
  const admin = createAdminClient()
  const { origin } = new URL(request.url)
  for (const { confirmation, inbox, shared } of messagesIn(payload, CONTACT)) {
    let confirmed = false
    if (confirmation) {
      const { data, error } = await admin.rpc('confirm_client_by_whatsapp', { p_phone: confirmation.phone, p_refs: confirmation.refs })
      // Meta renvoie le message plus tard ; confirmer deux fois ne change rien
      if (error) return new Response('Réessayer', { status: 500 })
      const orders = (data ?? []) as string[]
      for (const id of orders) notifyLater('client_confirmed', id)
      confirmed = orders.length > 0
    }
    if (shared && !(await confirmShared(admin, shared, origin))) return new Response('Réessayer', { status: 500 })
    if (!inbox) continue
    const { data: added, error } = await admin
      .from('whatsapp_messages')
      .upsert({ ...inbox, handled_at: confirmed ? new Date().toISOString() : null }, { onConflict: 'id', ignoreDuplicates: true })
      .select('id')
    if (error) return new Response('Réessayer', { status: 500 })
    if (!added?.length || confirmed) continue
    const password = asksPassword(inbox.body)
    const tracking = asksTracking(inbox.body)
    const answered =
      inbox.phone &&
      ((password && (await sendPasswordLinks(admin, inbox.phone, origin))) || (tracking && (await sendTracking(admin, inbox.phone, refsIn(inbox.body)))))
    if (answered) {
      await admin.from('whatsapp_messages').update({ handled_at: new Date().toISOString() }).in('id', [inbox.id])
      continue
    }
    // Numéro caché : le client le partage d'un bouton, l'admin n'a rien à faire
    const asked = !inbox.phone && inbox.user_id && (password || tracking || (await awaitsConfirmation(admin, inbox.body))) && (await askForPhone(inbox.user_id))
    if (!asked) notifyWhatsappMessage(inbox)
  }
  return new Response('OK')
}
