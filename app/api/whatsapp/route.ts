import { notifyLater } from '@/lib/notifications/later'
import { createAdminClient } from '@/lib/supabase/admin'
import { confirmationsIn, validSignature } from '@/lib/whatsapp-webhook'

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
 * sa commande depuis son propre numéro est confirmé sans intervention.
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
  const admin = createAdminClient()
  for (const { phone, refs } of confirmationsIn(payload)) {
    const { data, error } = await admin.rpc('confirm_client_by_whatsapp', { p_phone: phone, p_refs: refs })
    // Meta renvoie le message plus tard ; confirmer deux fois ne change rien
    if (error) return new Response('Réessayer', { status: 500 })
    for (const id of (data ?? []) as string[]) notifyLater('client_confirmed', id)
  }
  return new Response('OK')
}
