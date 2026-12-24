import 'server-only'
import CONTACT from '@/lib/contact.json'

/** Meta affiche le bouton lui-même, dans la langue du téléphone. */
const ASK = 'Pour confirmer votre commande, partagez votre numéro avec le bouton ci-dessous.\n\nلتأكيد طلبك، شارك رقمك بالزر أدناه.'

/**
 * Demande à une personne qui nous écrit de partager son numéro. Réponse gratuite chez
 * Meta jusqu'à 1 000 par mois. Faux si elle n'est pas partie : l'admin confirme alors.
 */
export async function askForPhone(userId: string): Promise<boolean> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  if (!token) return false
  try {
    const res = await fetch(`https://graph.facebook.com/v27.0/${CONTACT.metaId}/messages`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        recipient: userId,
        type: 'interactive',
        interactive: { type: 'request_contact_info', body: { text: ASK }, action: { name: 'request_contact_info' } },
      }),
      signal: AbortSignal.timeout(5_000),
    })
    if (res.ok) return true
    const { error } = (await res.json().catch(() => ({}))) as { error?: { code?: number; message?: string } }
    console.error(`[whatsapp] demande de numéro refusée par Meta : ${res.status} ${error?.code ?? ''} ${error?.message ?? ''}`)
  } catch {
    console.error('[whatsapp] demande de numéro : Meta ne répond pas')
  }
  return false
}
