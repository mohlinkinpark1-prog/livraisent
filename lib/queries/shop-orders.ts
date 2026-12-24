import type { SupabaseClient } from '@supabase/supabase-js'
import type { OrderStatus } from '@/lib/types'
import { allRows } from '@/lib/queries/all-rows'
import { statsSince, summarizeShopStats, type ShopStats, type StatOrder } from '@/lib/shop/stats'

export type ShopOrder = {
  id: string
  status: OrderStatus
  total_dzd: number
  shop_amount_dzd: number
  delivery_address: string
  notes: string | null
  cancel_reason: string | null
  created_at: string
  /** Client pas encore confirmé par WhatsApp (0029, 0030). */
  needs_confirmation?: boolean
  /** Produits signalés manquants : le client n'a pas encore répondu (0042). */
  missing_asked_at?: string | null
  items: Array<{ id?: string; product_name: string; quantity: number; line_total_dzd: number; missing?: boolean }>
}

export type ShopOrderGroups = {
  toAccept: ShopOrder[]
  preparing: ShopOrder[]
  withDriver: ShopOrder[]
  done: ShopOrder[]
}

const COLUMNS =
  'id, status, total_dzd, shop_amount_dzd, delivery_address, notes, cancel_reason, created_at, needs_confirmation, missing_asked_at, items:order_items(id, product_name, quantity, line_total_dzd, missing)'
const OPEN: OrderStatus[] = ['pending', 'accepted', 'ready', 'assigned', 'picked_up']

/** Minuit à Alger (UTC+1, sans heure d'été), en ISO, pour « les commandes du jour ». */
export function startOfDayAlgiers(now: Date): string {
  const algiers = new Date(now.getTime() + 60 * 60 * 1000)
  const midnightUtc = Date.UTC(algiers.getUTCFullYear(), algiers.getUTCMonth(), algiers.getUTCDate()) - 60 * 60 * 1000
  return new Date(midnightUtc).toISOString()
}

/** Répartit les commandes par étape, les plus anciennes d'abord (sauf terminées). */
export function groupShopOrders(orders: ShopOrder[]): ShopOrderGroups {
  const by = (statuses: OrderStatus[]) => orders.filter((o) => statuses.includes(o.status))
  return {
    toAccept: by(['pending']),
    preparing: by(['accepted']),
    withDriver: by(['ready', 'assigned', 'picked_up']),
    done: by(['delivered', 'failed', 'cancelled']).reverse(),
  }
}

/**
 * Commandes de la boutique : toutes celles en cours, quelle que soit leur date,
 * et celles terminées depuis minuit (RLS : la boutique ne voit que les siennes).
 */
export async function getShopOrders(supabase: SupabaseClient, shopId: string, now: Date): Promise<ShopOrderGroups> {
  const since = startOfDayAlgiers(now)
  const mine = () => supabase.from('orders').select(COLUMNS).eq('shop_id', shopId).order('created_at', { ascending: true }).order('id')
  const [open, done] = await Promise.all([
    allRows<ShopOrder>((from, to) => mine().in('status', OPEN).range(from, to)),
    // Une commande d'hier soir livrée ce matin compte aujourd'hui
    allRows<ShopOrder>((from, to) => mine().or(`delivered_at.gte.${since},cancelled_at.gte.${since}`).range(from, to)),
  ])
  const error = open.error ?? done.error
  if (error) throw new Error(`Impossible de charger les commandes : ${error.message}`)
  return groupShopOrders([...open.data, ...done.data])
}

/** Commandes des 30 derniers jours pour les statistiques (RLS : la boutique). */
export async function getShopStats(supabase: SupabaseClient, shopId: string, now: Date): Promise<ShopStats> {
  const { data } = await allRows<StatOrder>((from, to) =>
    supabase
      .from('orders')
      .select('status, created_at, shop_amount_dzd, items:order_items(product_name, quantity, line_total_dzd)')
      .eq('shop_id', shopId)
      .gte('created_at', statsSince(now))
      .order('created_at')
      .order('id')
      .range(from, to),
  )
  return summarizeShopStats(data, now)
}
