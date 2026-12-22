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
