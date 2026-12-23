import { createHmac, timingSafeEqual } from 'node:crypto'

export type IncomingConfirmation = { phone: string; refs: string[] }

/** Le corps vient-il bien de Meta ? (en-tête X-Hub-Signature-256, clé secrète de l'app) */
export function validSignature(body: string, header: string | null, secret: string): boolean {
  const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(body).digest('hex')}`)
  const received = Buffer.from(header ?? '')
  return received.length === expected.length && timingSafeEqual(received, expected)
}

type Message = { from?: unknown; type?: unknown; text?: { body?: unknown } }
type Payload = { entry?: Array<{ changes?: Array<{ value?: { messages?: Message[] } }> }> }

/**
 * Messages texte envoyés par un mobile algérien et qui citent au moins un numéro
 * de commande. `from` est le numéro garanti par WhatsApp ; il peut manquer si la
 * personne le cache derrière un nom d'utilisateur : l'admin confirme alors à la main.
 */
export function confirmationsIn(payload: unknown): IncomingConfirmation[] {
  const messages = ((payload as Payload | null)?.entry ?? []).flatMap((e) =>
    (e?.changes ?? []).flatMap((c) => c?.value?.messages ?? []),
  )
  return messages.flatMap((m) => {
    if (typeof m?.from !== 'string' || !/^213[5-7]\d{8}$/.test(m.from) || typeof m.text?.body !== 'string') return []
    const refs = [...new Set(m.text.body.toLowerCase().match(/\b[0-9a-f]{8}\b/g) ?? [])].slice(0, 5)
    return refs.length ? [{ phone: `0${m.from.slice(3)}`, refs }] : []
  })
}
