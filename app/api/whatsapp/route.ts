import CONTACT from '@/lib/contact.json'
import { notifyLater } from '@/lib/notifications/later'
import { notifyWhatsappMessage } from '@/lib/notifications/whatsapp'
import { createAdminClient } from '@/lib/supabase/admin'
import { messagesIn, summaryOf, validSignature } from '@/lib/whatsapp-webhook'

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
 * messages attendent l'admin sur /admin/messages.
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
  for (const { confirmation, inbox } of messagesIn(payload, CONTACT)) {
    let confirmed = false
    if (confirmation) {
      const { data, error } = await admin.rpc('confirm_client_by_whatsapp', { p_phone: confirmation.phone, p_refs: confirmation.refs })
      // Meta renvoie le message plus tard ; confirmer deux fois ne change rien
      if (error) return new Response('Réessayer', { status: 500 })
      const orders = (data ?? []) as string[]
      for (const id of orders) notifyLater('client_confirmed', id)
      confirmed = orders.length > 0
    }
    if (!inbox) continue
    const { data: added, error } = await admin
      .from('whatsapp_messages')
      .upsert({ ...inbox, handled_at: confirmed ? new Date().toISOString() : null }, { onConflict: 'id', ignoreDuplicates: true })
      .select('id')
    if (error) return new Response('Réessayer', { status: 500 })
    if (added?.length && !confirmed) notifyWhatsappMessage(inbox)
  }
  return new Response('OK')
}
