import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getOrderDetail } from '@/lib/queries/orders'

type Row = Record<string, unknown>

function fakeClient(tables: Record<string, Row[]>, calls: string[] = []) {
  return {
    from(table: string) {
      calls.push(table)
      let rows = [...(tables[table] ?? [])]
      const q = {
        select: () => q,
        eq: (col: string, val: unknown) => {
          rows = rows.filter((r) => r[col] === val)
          return q
        },
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then: (resolve: (v: { data: Row[]; error: null }) => unknown) => resolve({ data: rows, error: null }),
      }
      return q
    },
  } as unknown as SupabaseClient
}

const ORDER_ID = '11111111-1111-4111-8111-111111111111'
const base = { id: ORDER_ID, customer_id: 'c1', shop_id: 's1', status: 'assigned', total_dzd: 1200 }
const tables = (status = 'assigned') => ({
  orders: [{ ...base, status }],
  order_items: [{ id: 'i1', order_id: ORDER_ID, product_name: 'Pain', unit_price_dzd: 50, quantity: 2, line_total_dzd: 100 }],
  shops: [{ id: 's1', name: 'Boulangerie' }],
  delivery_codes: [{ order_id: ORDER_ID, code: '4821' }],
})

describe('getOrderDetail', () => {
  it('renvoie la commande, ses lignes, la boutique et le code au client', async () => {
    const result = await getOrderDetail(fakeClient(tables()), ORDER_ID, 'c1')
    expect(result?.order.total_dzd).toBe(1200)
    expect(result?.items).toHaveLength(1)
    expect(result?.shopName).toBe('Boulangerie')
    expect(result?.deliveryCode).toBe('4821')
  })

  it("ne demande pas le code si ce n'est pas le client", async () => {
    const calls: string[] = []
    const result = await getOrderDetail(fakeClient(tables(), calls), ORDER_ID, 'boutique1')
    expect(result?.deliveryCode).toBeNull()
    expect(calls).not.toContain('delivery_codes')
  })

  it('cache le code une fois la commande terminée', async () => {
    const result = await getOrderDetail(fakeClient(tables('delivered')), ORDER_ID, 'c1')
    expect(result?.deliveryCode).toBeNull()
  })

  it('renvoie null pour un identifiant invalide ou une commande invisible', async () => {
    expect(await getOrderDetail(fakeClient(tables()), 'pas-un-uuid', 'c1')).toBeNull()
    expect(await getOrderDetail(fakeClient({ orders: [] }), ORDER_ID, 'c1')).toBeNull()
  })
})
