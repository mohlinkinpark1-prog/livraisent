import type { SupabaseClient } from '@supabase/supabase-js'

export type OrderMessage = { id: string; order_id: string; sender_id: string; body: string; created_at: string }

/** La messagerie est ouverte quand un livreur a pris la course et tant qu'elle n'est pas livrée. */
export function chatOpen(order: { status: string; driver_id: string | null }): boolean {
  return order.driver_id !== null && (order.status === 'assigned' || order.status === 'picked_up')
}

/** Messages d'une course, les plus anciens d'abord (RLS : client, livreur, admin). */
export async function getOrderMessages(supabase: SupabaseClient, orderId: string): Promise<OrderMessage[]> {
  const { data } = await supabase
    .from('order_messages')
    .select('id, order_id, sender_id, body, created_at')
    .eq('order_id', orderId)
    .order('created_at', { ascending: true })
    .limit(200)
  return (data ?? []) as OrderMessage[]
}

/** Aperçu du message dans la notification : une ligne, 120 caractères. */
export function previewOf(body: string): string {
  const line = body.replace(/\s+/g, ' ').trim()
  return line.length > 120 ? `${line.slice(0, 119)}…` : line
}

/** Ajoute un message sans doublon (envoi local + écho du temps réel), triés par date. */
export function mergeMessage(list: OrderMessage[], m: OrderMessage): OrderMessage[] {
  if (list.some((x) => x.id === m.id)) return list
  return [...list, m].sort((a, b) => a.created_at.localeCompare(b.created_at))
}
