import type { SupabaseClient } from '@supabase/supabase-js'
import { monthRange, type StatementOrder } from '@/lib/shop/statement'

const PAGE = 1000 // au plus par réponse de la base

/** Toutes les commandes livrées du mois : un relevé incomplet serait faux, une erreur arrête tout. */
export async function getStatementOrders(supabase: SupabaseClient, shopId: string, month: string): Promise<StatementOrder[]> {
  const { from, to } = monthRange(month)
  const orders: StatementOrder[] = []
  for (;;) {
    const { data, error } = await supabase
      .from('orders')
      .select('id, delivered_at, shop_amount_dzd, shop_paid_at, items:order_items(product_name, quantity)')
      .eq('shop_id', shopId)
      .eq('status', 'delivered')
      .gte('delivered_at', from)
      .lt('delivered_at', to)
      .order('delivered_at')
      .order('id')
      .range(orders.length, orders.length + PAGE - 1)
    if (error) throw new Error(`Impossible de charger le relevé : ${error.message}`)
    orders.push(...((data ?? []) as StatementOrder[]))
    if ((data ?? []).length < PAGE) return orders
  }
}
