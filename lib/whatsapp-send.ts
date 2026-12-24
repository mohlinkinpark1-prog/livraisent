import 'server-only'
import CONTACT from '@/lib/contact.json'

/** Meta affiche le bouton lui-même, dans la langue du téléphone. */
const ASK = 'Pour continuer, partagez votre numéro avec le bouton ci-dessous.\n\nللمتابعة، شارك رقمك بالزر أدناه.'

/** Gratuit chez Meta jusqu'à 1 000 par mois. Rend l'identifiant du message, ou null s'il n'est pas parti. */
async function send(message: object): Promise<string | null> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  if (!token) return null
  try {
    const res = await fetch(`https://graph.facebook.com/v27.0/${CONTACT.metaId}/messages`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        ...message,
      }),
      signal: AbortSignal.timeout(5_000),
    })
    const { error, messages } = ((await res.json().catch(() => null)) ?? {}) as { error?: { code?: number; message?: string }; messages?: Array<{ id?: string }> }
    if (res.ok) return messages?.[0]?.id ?? crypto.randomUUID()
    console.error(`[whatsapp] réponse refusée par Meta : ${res.status} ${error?.code ?? ''} ${error?.message ?? ''}`)
  } catch {
    console.error('[whatsapp] réponse : Meta ne répond pas')
  }
  return null
}

/** Demande à une personne qui nous écrit de partager son numéro. Faux si la demande n'est pas partie. */
export async function askForPhone(userId: string): Promise<boolean> {
  const id = await send({
    recipient: userId,
    type: 'interactive',
    interactive: { type: 'request_contact_info', body: { text: ASK }, action: { name: 'request_contact_info' } },
  })
  return id !== null
}

/**
 * Répond à une personne qui nous a écrit il y a moins de 24 h : son numéro (213…), ou
 * l'identifiant de Meta si elle le cache.
 */
export function sendText(to: string | { userId: string }, text: string): Promise<string | null> {
  return send({ ...(typeof to === 'string' ? { to } : { recipient: to.userId }), type: 'text', text: { body: text, preview_url: false } })
}
