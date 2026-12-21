import type { SupabaseClient } from '@supabase/supabase-js'
import { earningOf } from '@/lib/driver/earnings'
import type { OrderStatus } from '@/lib/types'
import { FR_DATE_LOCALE } from '@/lib/i18n/core'

export type HistoryEntry = {
  id: string
  status: OrderStatus
  kind: 'shop' | 'errand'
  total_dzd: number
  driver_amount_dzd: number
  purchase_amount_dzd?: number | null
  delivery_address: string
  pickup_address: string | null
  item_description: string | null
  created_at: string
  delivered_at: string | null
  shop: { name: string } | null
}

const COLUMNS =
  'id, status, kind, total_dzd, driver_amount_dzd, purchase_amount_dzd, delivery_address, pickup_address, item_description, created_at, delivered_at, shop:shops(name)'

/** Toutes les commandes du client, les plus récentes d'abord (RLS : les siennes). */
export async function getCustomerHistory(supabase: SupabaseClient, customerId: string, limit = 50): Promise<HistoryEntry[]> {
  const { data } = await supabase
    .from('orders')
    .select(COLUMNS)
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false })
    .limit(limit)
  return (data ?? []) as unknown as HistoryEntry[]
}

/** Courses terminées ou annulées du livreur, les plus récentes d'abord (RLS : les siennes). */
export async function getDriverHistory(supabase: SupabaseClient, driverId: string, limit = 50): Promise<HistoryEntry[]> {
  const { data } = await supabase
    .from('orders')
    .select(COLUMNS)
    .eq('driver_id', driverId)
    .in('status', ['delivered', 'failed', 'cancelled'])
    .order('created_at', { ascending: false })
    .limit(limit)
  return (data ?? []) as unknown as HistoryEntry[]
}

/** Total gagné par le livreur sur les courses livrées de la liste. */
export function totalEarned(entries: HistoryEntry[]): number {
  return entries.filter((e) => e.status === 'delivered').reduce((sum, e) => sum + earningOf(e), 0)
}

/** « 21 déc. 2026, 10:45 », heure d'Alger. */
export function formatWhen(iso: string, locale = FR_DATE_LOCALE): string {
  return new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Algiers' })
}
