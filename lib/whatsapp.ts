import CONTACT from '@/lib/contact.json'

/** Lien WhatsApp vers un numéro algérien (0555123456), avec un message déjà écrit. */
export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${phone.replace(/^0/, '213')}?text=${encodeURIComponent(text)}`
}

/** Lien WhatsApp vers Wassalli. */
export function wassalliUrl(text: string): string {
  return whatsappUrl(CONTACT.whatsapp, text)
}

/** Numéro court d'une commande, le même dans l'app, le message WhatsApp et l'admin. */
export function orderRef(orderId: string): string {
  return orderId.slice(0, 8)
}

/**
 * Numéro WhatsApp relié à l'application (API de Meta, sans le 0 : 213…). Quand il
 * est réglé, le message du client arrive à /api/whatsapp et le confirme tout seul.
 * Sinon il part au contact de Wassalli, et l'admin ou le livreur confirme.
 */
const CONFIRM_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_CONFIRM_NUMBER
export const AUTO_CONFIRM = Boolean(CONFIRM_NUMBER)

export function confirmUrl(text: string): string {
  return CONFIRM_NUMBER ? whatsappUrl(CONFIRM_NUMBER, text) : wassalliUrl(text)
}
