import 'server-only'
import { isApproximate } from '@/lib/geo/accuracy'
import { distanceKm } from '@/lib/geo/distance'
import { formatDzd } from '@/lib/money'
import { sendPushToUsers, type PushPayload } from '@/lib/notifications/send'
import { createAdminClient } from '@/lib/supabase/admin'
import { trackOnWhatsapp } from '@/lib/whatsapp-tracking'

export type OrderEvent =
  | 'created'
  | 'accepted'
  | 'rejected'
  | 'ready'
  | 'assigned'
  | 'picked_up'
  | 'delivered'
  | 'counter_offer'
  | 'counter_accepted'
  | 'admin_cancelled'
  | 'reminder'
  | 'expired'
  | 'no_answer'
  | 'released'
  | 'failed'
  | 'client_cancelled'
  | 'client_confirmed'
  | 'missing_asked'
  | 'missing_accepted'

/** Livreurs prévenus d'une course prête : en ligne, vus il y a moins de 10 min, à moins de 15 km. */
const DRIVER_RADIUS_KM = 15
const DRIVER_SEEN_MS = 10 * 60_000

type OrderInfo = {
  id: string
  customer_id: string
  driver_id?: string | null
  delivery_fee_dzd?: number
  total_dzd: number
  shop_amount_dzd: number
  driver_amount_dzd: number
  cancel_reason: string | null
  shop: { name: string; owner_id: string; lat: number; lng: number } | null
  kind?: 'shop' | 'errand'
  pickup_lat?: number | null
  pickup_lng?: number | null
  needs_confirmation?: boolean
  customer?: { phone: string | null } | null
}

type Message = { to: string[]; payload: PushPayload }

/** Qui prévenir et avec quel texte, pour chaque étape. Fonction pure (testée). */
export function messagesFor(event: OrderEvent, o: OrderInfo, driverIds: string[] = []): Message[] {
  const errand = o.kind === 'errand'
  const shopName = o.shop?.name ?? (errand ? 'Livraison libre' : 'La boutique')
  const owner = o.shop ? [o.shop.owner_id] : []
  const client = [o.customer_id]
  const clientUrl = `/orders/${o.id}`
  switch (event) {
    case 'created':
      return [{ to: owner, payload: { title: 'Nouvelle commande', body: `${formatDzd(o.total_dzd)} : à accepter`, url: '/boutique/orders' } }]
    case 'accepted':
      return [{ to: client, payload: { title: 'Commande acceptée', body: `${shopName} prépare votre commande`, url: clientUrl } }]
    case 'rejected':
      return [
        {
          to: client,
          payload: {
            title: 'Commande annulée par la boutique',
            body: o.cancel_reason ? `Motif : ${o.cancel_reason}` : `${shopName} ne peut pas la préparer`,
            url: clientUrl,
          },
        },
      ]
    case 'ready':
      return [
        { to: driverIds, payload: { title: 'Nouvelle course', body: `${shopName} · ${formatDzd(o.delivery_fee_dzd ?? o.driver_amount_dzd)} pour vous`, url: '/livreur/offers' } },
      ]
    case 'reminder':
      return [
        { to: driverIds, payload: { title: 'Course toujours disponible', body: `${shopName} · ${formatDzd(o.delivery_fee_dzd ?? o.driver_amount_dzd)} pour vous, personne ne l’a encore prise`, url: '/livreur/offers' } },
      ]
    case 'expired':
      return [
        {
          to: [...client, ...owner],
          payload: { title: 'Commande annulée', body: 'Aucun livreur n’a pris la course à temps. Vous pouvez la repasser.', url: clientUrl },
        },
      ]
    case 'no_answer':
      return [
        { to: client, payload: { title: 'Commande annulée', body: `${shopName} n’a pas répondu à temps. Vous pouvez commander ailleurs.`, url: clientUrl } },
        { to: owner, payload: { title: 'Commande annulée, sans réponse', body: `${formatDzd(o.total_dzd)} : acceptez les commandes dans les 30 minutes`, url: '/boutique/orders' } },
      ]
    case 'released':
      return [
        { to: client, payload: { title: 'Votre livreur ne peut plus venir', body: 'On cherche un autre livreur.', url: clientUrl } },
        { to: owner, payload: { title: 'Le livreur a rendu la course', body: 'On cherche un autre livreur. Gardez la commande prête.', url: '/boutique/orders' } },
      ]
    case 'failed':
      return [
        { to: client, payload: { title: 'Livraison impossible', body: o.cancel_reason ? `Motif : ${o.cancel_reason}` : 'Le livreur n’a pas pu livrer', url: clientUrl } },
        { to: owner, payload: { title: 'Livraison impossible', body: o.cancel_reason ? `Motif : ${o.cancel_reason}` : 'Le livreur n’a pas pu livrer', url: '/boutique/orders' } },
      ]
    case 'client_cancelled':
      return [{ to: owner, payload: { title: 'Commande annulée par le client', body: `${formatDzd(o.total_dzd)} : ne la préparez pas`, url: '/boutique/orders' } }]
    case 'missing_asked':
      return [{ to: client, payload: { title: 'Un produit manque', body: `${shopName} attend votre réponse pour envoyer le reste`, url: clientUrl } }]
    case 'missing_accepted':
      return [{ to: owner, payload: { title: 'Le client veut le reste', body: `Préparez la commande : ${formatDzd(o.shop_amount_dzd)} pour vous`, url: '/boutique/orders' } }]
    case 'client_confirmed':
      return [
        {
          to: o.driver_id ? [o.driver_id] : [],
          payload: { title: 'Client confirmé', body: 'Vous pouvez continuer la course.', url: `/livreur/course/${o.id}` },
        },
      ]
    case 'assigned':
      return [
        { to: client, payload: { title: 'Un livreur a pris votre commande', body: errand ? 'Il va chercher le colis au point de départ' : `Il va la chercher chez ${shopName}`, url: clientUrl } },
        { to: owner, payload: { title: 'Livreur en route', body: 'Un livreur arrive pour récupérer la commande', url: '/boutique/orders' } },
      ]
    case 'picked_up':
      return [{ to: client, payload: { title: 'Votre commande arrive', body: `Préparez ${formatDzd(o.total_dzd)} en espèces et votre code`, url: clientUrl } }]
    case 'admin_cancelled':
      return [
        {
          to: [...client, ...owner, ...(o.driver_id ? [o.driver_id] : [])],
          payload: { title: 'Commande annulée', body: o.cancel_reason ? `Motif : ${o.cancel_reason}` : 'Annulée par Wassalli', url: clientUrl },
        },
      ]
    case 'counter_offer':
      return [{ to: client, payload: { title: 'Un livreur propose un autre prix', body: 'Acceptez ou refusez son offre', url: clientUrl } }]
    case 'counter_accepted':
      return [
        {
          to: o.driver_id ? [o.driver_id] : [],
          payload: { title: 'Prix accepté', body: `Course à ${formatDzd(o.delivery_fee_dzd ?? o.driver_amount_dzd)} : allez à ${shopName}`, url: `/livreur/course/${o.id}` },
        },
      ]
    case 'delivered':
      return [
        { to: client, payload: { title: 'Commande livrée', body: 'Merci d’avoir commandé avec Wassalli', url: clientUrl } },
        { to: owner, payload: { title: 'Commande livrée', body: `Le livreur vous remet ${formatDzd(o.shop_amount_dzd)}`, url: '/boutique/orders' } },
      ]
  }
}

/**
 * Prévient les bonnes personnes après une étape de la commande.
 * À appeler dans after() : ne bloque pas l'action et ne lève jamais.
 */
export async function notifyOrderEvent(event: OrderEvent, orderId: string): Promise<void> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !(process.env.VAPID_PRIVATE_KEY || process.env.WHATSAPP_ACCESS_TOKEN)) return
  try {
    const admin = createAdminClient()
    const { data } = await admin
      .from('orders')
      .select('id, customer_id, driver_id, delivery_fee_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd, cancel_reason, kind, pickup_lat, pickup_lng, needs_confirmation, customer:profiles!orders_customer_id_fkey(phone), shop:shops(name, owner_id, lat, lng)')
      .eq('id', orderId)
      .maybeSingle()
    const order = data as unknown as OrderInfo | null
    if (!order) return

    let driverIds: string[] = []
    // Point de retrait : la boutique, ou le départ d'une livraison libre
    const origin =
      order.shop ??
      (order.pickup_lat != null && order.pickup_lng != null ? { lat: order.pickup_lat, lng: order.pickup_lng } : null)
    if ((event === 'ready' || event === 'reminder') && origin) {
      const since = new Date(Date.now() - DRIVER_SEEN_MS).toISOString()
      const { data: drivers } = await admin
        .from('driver_profiles')
        .select('id, current_lat, current_lng, accuracy_m')
        .eq('is_online', true)
        .eq('is_active', true)
        .gte('last_seen_at', since)
      const shop = origin
      // Position inconnue ou approximative (PC sans GPS) : on prévient quand même le livreur
      driverIds = ((drivers ?? []) as Array<{ id: string; current_lat: number | null; current_lng: number | null; accuracy_m?: number | null }>)
        .filter(
          (d) =>
            d.current_lat === null ||
            d.current_lng === null ||
            isApproximate(d.accuracy_m) ||
            distanceKm(shop, { lat: d.current_lat, lng: d.current_lng }) <= DRIVER_RADIUS_KM,
        )
        .map((d) => d.id)
    }

    const messages = messagesFor(event, order, driverIds)
    if (process.env.NODE_ENV !== 'production') {
      console.info(`[push] ${event} ${orderId} → ${messages.map((m) => `${m.payload.title} (${m.to.length})`).join(', ')}`)
    }
    await Promise.all([trackOnWhatsapp(admin, event, order), ...messages.map((m) => sendPushToUsers(m.to, m.payload))])
  } catch (e) {
    console.error('Notification de commande non envoyée', e)
  }
}
