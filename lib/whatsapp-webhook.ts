import { createHmac, timingSafeEqual } from 'node:crypto'

/** Meta n'accepte une réponse libre que dans les 24 h après le dernier message reçu. */
export const REPLY_WINDOW_MS = 24 * 60 * 60 * 1000

export type IncomingConfirmation = { phone: string; refs: string[] }

/** Le corps vient-il bien de Meta ? (en-tête X-Hub-Signature-256, clé secrète de l'app) */
export function validSignature(body: string, header: string | null, secret: string): boolean {
  const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(body).digest('hex')}`)
  const received = Buffer.from(header ?? '')
  return received.length === expected.length && timingSafeEqual(received, expected)
}

type Message = {
  id?: unknown
  from?: unknown
  from_user_id?: unknown
  timestamp?: unknown
  type?: unknown
  text?: { body?: unknown }
  contacts?: Array<{ origin?: unknown; phones?: Array<{ phone?: unknown; wa_id?: unknown }> }>
}
type Value = {
  metadata?: { display_phone_number?: unknown; phone_number_id?: unknown }
  contacts?: Array<{ wa_id?: unknown; profile?: { name?: unknown } }>
  messages?: Message[]
  statuses?: unknown[]
}
type Payload = { entry?: Array<{ changes?: Array<{ value?: Value }> }> }

function valuesIn(payload: unknown): Value[] {
  return ((payload as Payload | null)?.entry ?? []).flatMap((e) => (e?.changes ?? []).flatMap((c) => c?.value ?? []))
}

/**
 * Le message texte d'un mobile algérien qui cite au moins un numéro de commande.
 * `from` est le numéro garanti par WhatsApp ; il peut manquer si la personne le
 * cache derrière un nom d'utilisateur : l'admin confirme alors à la main.
 */
function confirmationOf(m: Message): IncomingConfirmation | null {
  const phone = localMobile(m?.from)
  if (!phone || typeof m.text?.body !== 'string') return null
  const refs = refsIn(m.text.body)
  return refs.length ? { phone, refs } : null
}

/** 213555667788 → 0555667788 ; null si ce n'est pas un mobile algérien. */
export function localMobile(phone: unknown): string | null {
  return typeof phone === 'string' && /^213[5-7]\d{8}$/.test(phone) ? `0${phone.slice(3)}` : null
}

/** Numéros de commande cités dans un message. */
export function refsIn(body: string): string[] {
  return [...new Set(body.toLowerCase().match(/\b[0-9a-f]{8}\b/g) ?? [])].slice(0, 5)
}

/** Filtre des commandes dont le numéro court est cité. */
export function citedOrders(refs: string[]): string {
  return refs.map((r) => `and(id.gte.${r}-0000-0000-0000-000000000000,id.lte.${r}-ffff-ffff-ffff-ffffffffffff)`).join(',')
}

/** La personne demande-t-elle où en est une commande qu'elle cite ? En français ou en arabe. */
export function asksTracking(body: string): boolean {
  return /suivre|متابعة/i.test(body) && refsIn(body).length > 0
}

/** La personne a-t-elle oublié son mot de passe ? En français ou en arabe. */
export function asksPassword(body: string): boolean {
  return /mot de passe|كلمة (المرور|السر)/i.test(body)
}

/** Numéro partagé avec notre bouton ; une carte de contact envoyée à la main ne prouve rien. */
function sharedPhoneOf(m: Message): string | null {
  const card = m.type === 'contacts' ? m.contacts?.find((c) => c?.origin === 'contact_request') : undefined
  const digits = String(card?.phones?.[0]?.wa_id ?? card?.phones?.[0]?.phone ?? '').replace(/\D/g, '')
  return /^\d{6,15}$/.test(digits) ? digits : null
}

/** Le contact de Wassalli : son numéro, et son identifiant chez Meta. */
export type InboxNumber = { whatsapp: string; metaId: string }

/** L'identifiant suffit : Meta ne garantit pas la forme du numéro affiché. */
function isFor(v: Value, inbox: InboxNumber): boolean {
  return v.metadata?.phone_number_id === inbox.metaId || String(v.metadata?.display_phone_number ?? '').replace(/\D/g, '') === inbox.whatsapp
}

/**
 * Ce que Meta a envoyé, pour les journaux de Vercel : jamais le texte, ni le
 * numéro du client, seulement la fin du numéro qui a reçu le message.
 */
export function summaryOf(payload: unknown, inbox: InboxNumber): string {
  const parts = valuesIn(payload).map((v) => {
    const to = String(v.metadata?.display_phone_number ?? '').replace(/\D/g, '').slice(-4) || '?'
    return `vers …${to} (${isFor(v, inbox) ? 'Wassalli' : 'autre numéro'}) : ${v.messages?.length ?? 0} message(s), ${v.statuses?.length ?? 0} statut(s)`
  })
  return `[whatsapp] ${parts.join(' | ') || 'rien de lisible'}`
}

export type InboxMessage = { id: string; user_id: string | null; phone: string | null; name: string | null; body: string; sent_at: string }
/** `shared` : la personne vient de partager son numéro, à notre demande. */
export type IncomingMessage = {
  confirmation: IncomingConfirmation | null
  inbox: InboxMessage | null
  shared: { userId: string; phone: string } | null
}

/** Ce qu'on affiche à la place d'un message sans texte. */
const KINDS: Record<string, string> = {
  image: 'Photo',
  video: 'Vidéo',
  audio: 'Message vocal',
  document: 'Document',
  sticker: 'Autocollant',
  location: 'Position',
  contacts: 'Contact',
}

/**
 * Messages reçus : la confirmation de commande qu'ils contiennent, et ce qu'il
 * faut garder pour l'admin. Seuls les messages envoyés au contact de Wassalli
 * (`inbox`) sont gardés, jamais ceux d'un autre numéro relié à la même app.
 */
export function messagesIn(payload: unknown, inbox: InboxNumber): IncomingMessage[] {
  return valuesIn(payload).flatMap((v) => {
    const forInbox = isFor(v, inbox)
    return (v.messages ?? []).map((m) => {
      const confirmation = confirmationOf(m)
      if (!forInbox || typeof m?.id !== 'string' || m.type === 'reaction') return { confirmation, inbox: null, shared: null }
      const userId = typeof m.from_user_id === 'string' ? m.from_user_id : null
      const sharedPhone = sharedPhoneOf(m)
      if (userId && sharedPhone) return { confirmation, inbox: null, shared: { userId, phone: sharedPhone } }
      const phone = typeof m.from === 'string' && /^\d{6,15}$/.test(m.from) ? m.from : null
      const contact = v.contacts?.find((c) => c?.wa_id === m.from) ?? (v.contacts?.length === 1 ? v.contacts[0] : undefined)
      const name = typeof contact?.profile?.name === 'string' ? contact.profile.name.slice(0, 120) : null
      const text = typeof m.text?.body === 'string' ? m.text.body.slice(0, 4096) : null
      const seconds = Number(m.timestamp)
      return {
        confirmation,
        shared: null,
        inbox: {
          id: m.id,
          user_id: userId,
          phone,
          name,
          body: text ?? `[${KINDS[String(m.type)] ?? 'Message non lisible ici'}]`,
          sent_at: new Date(seconds > 0 ? seconds * 1000 : Date.now()).toISOString(),
        },
      }
    })
  })
}
