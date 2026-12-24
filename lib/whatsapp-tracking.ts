import 'server-only'
import { formatDzd } from '@/lib/money'
import type { OrderEvent } from '@/lib/notifications/order-events'
import type { createAdminClient } from '@/lib/supabase/admin'
import { orderRef } from '@/lib/whatsapp'
import { sendText } from '@/lib/whatsapp-send'
import { asksTracking, citedOrders, localMobile, REPLY_WINDOW_MS } from '@/lib/whatsapp-webhook'

type Admin = ReturnType<typeof createAdminClient>
type Status = 'pending' | 'accepted' | 'ready' | 'assigned' | 'picked_up' | 'delivered' | 'failed' | 'cancelled'
type TrackedOrder = {
  id: string
  kind?: 'shop' | 'errand'
  total_dzd: number
  cancel_reason: string | null
  shop: { name: string } | null
}

/** Par numéro et par jour : au-delà, l'admin regarde. */
const MAX_PER_DAY = 10

/** Étapes envoyées toutes seules ; les autres restent dans l'application. */
const STEPS: Partial<Record<OrderEvent, Status>> = {
  accepted: 'accepted',
  picked_up: 'picked_up',
  delivered: 'delivered',
  rejected: 'cancelled',
  expired: 'cancelled',
  no_answer: 'cancelled',
  admin_cancelled: 'cancelled',
  failed: 'failed',
}

/** Où en est la commande, en français puis en arabe. */
export function trackingText(status: Status, o: TrackedOrder): string {
  const total = formatDzd(o.total_dzd)
  const lines: Record<Status, [string, string]> = {
    pending: ['En attente de la boutique.', 'في انتظار رد المحل.'],
    accepted: ['Acceptée, en préparation.', 'تم قبولها، وهي قيد التحضير.'],
    ready: ['On cherche un livreur.', 'نبحث عن سائق توصيل.'],
    assigned: ['Un livreur s’en occupe.', 'تكفّل بها سائق التوصيل.'],
    picked_up: [`En route ! Préparez ${total} en espèces et votre code.`, `في الطريق إليك! حضّر ${total} نقدًا ورمزك.`],
    delivered: ['Livrée. Merci !', 'تم التوصيل. شكرًا لك!'],
    failed: ['La livraison n’a pas pu se faire.', 'تعذّر التوصيل.'],
    cancelled: ['Annulée.', 'أُلغيت.'],
  }
  const [fr, ar] = lines[status]
  const reason = o.cancel_reason && (status === 'cancelled' || status === 'failed') ? `\nMotif : ${o.cancel_reason}` : ''
  return `Commande n° ${orderRef(o.id)}${o.shop ? ` (${o.shop.name})` : ''}\n${fr}${reason}\n\n${ar}`
}

/**
 * Prévient le client sur WhatsApp, seulement s'il nous a écrit de ce numéro il y a
 * moins de 24 h : Meta refuse les autres, et le numéro d'un compte n'est pas prouvé.
 */
export async function trackOnWhatsapp(
  admin: Admin,
  event: OrderEvent,
  order: TrackedOrder & { needs_confirmation?: boolean; customer?: { phone: string | null } | null },
): Promise<void> {
  // Une livraison libre n'a pas de boutique qui accepte : le livreur qui la prend est la première étape
  const status = event === 'assigned' && order.kind === 'errand' ? 'assigned' : STEPS[event]
  const local = order.customer?.phone
  if (!status || !local || order.needs_confirmation || !process.env.WHATSAPP_ACCESS_TOKEN) return
  const phone = local.replace(/^0/, '213')
  const { data } = await admin
    .from('whatsapp_messages')
    .select('id')
    .eq('phone', phone)
    .eq('outgoing', false)
    .gte('sent_at', new Date(Date.now() - REPLY_WINDOW_MS).toISOString())
    .limit(1)
  if (data?.length) await sendText(phone, trackingText(status, order))
}

/** Répond à un client qui demande à suivre sa commande. Faux si l'admin doit s'en occuper. */
export async function sendTracking(admin: Admin, phone: string, refs: string[]): Promise<boolean> {
  const local = localMobile(phone)
  if (!local || !refs.length) return false
  const { data: recent, error } = await admin
    .from('whatsapp_messages')
    .select('body')
    .eq('phone', phone)
    .eq('outgoing', false)
    .gte('sent_at', new Date(Date.now() - REPLY_WINDOW_MS).toISOString())
    .limit(50)
  if (error || (recent ?? []).filter((m) => asksTracking(m.body as string)).length > MAX_PER_DAY) return false

  const { data } = await admin
    .from('orders')
    .select('id, status, kind, total_dzd, cancel_reason, shop:shops(name), customer:profiles!orders_customer_id_fkey!inner(phone)')
    .eq('customer.phone', local)
    .or(citedOrders(refs))
    .limit(5)
  const orders = (data ?? []) as unknown as Array<TrackedOrder & { status: Status }>
  if (!orders.length) return false
  const sent = await Promise.all(orders.map((o) => sendText(phone, trackingText(o.status, o))))
  return sent.every(Boolean)
}
