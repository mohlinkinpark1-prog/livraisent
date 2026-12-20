import { describe, expect, it } from 'vitest'
import { createTestUser, hasTestDb, serviceClient } from './helpers'

// Tests contre le projet Supabase de dev. Les mêmes règles sont aussi testées
// en SQL (supabase/tests/rls_test.sql) sans réseau.
describe.skipIf(!hasTestDb)('RLS orders', () => {
  async function createOrder(customerId: string, status: 'pending' | 'ready') {
    const svc = serviceClient()
    const owner = await createTestUser('boutique')
    const shop = await svc.from('shops').insert({
      owner_id: owner.id, name: 'Épicerie Test', address: '12 rue Didouche Mourad, Alger',
      lat: 36.7538, lng: 3.0588, is_open: true,
    }).select().single()
    expect(shop.error).toBeNull()
    const order = await svc.from('orders').insert({
      customer_id: customerId, shop_id: shop.data!.id, status,
      subtotal_dzd: 1000, delivery_fee_dzd: 200, total_dzd: 1200,
      shop_amount_dzd: 1000, driver_amount_dzd: 200, platform_amount_dzd: 0,
      delivery_address: 'Cité 5 Juillet, Bab Ezzouar', delivery_lat: 36.7213, delivery_lng: 3.1828,
    }).select().single()
    expect(order.error).toBeNull()
    return order.data!
  }

  it("un client ne peut pas lire la commande d'un autre client", async () => {
    const alice = await createTestUser('client')
    const bob = await createTestUser('client')
    const order = await createOrder(alice.id, 'pending')
    const seen = await bob.client.from('orders').select().eq('id', order.id)
    expect(seen.data).toEqual([])
  })

  it("une commande prête n'est visible que par un livreur actif", async () => {
    const alice = await createTestUser('client')
    const order = await createOrder(alice.id, 'ready')
    const bob = await createTestUser('client')
    const otherShop = await createTestUser('boutique')
    const driver = await createTestUser('livreur')

    expect((await bob.client.from('orders').select().eq('id', order.id)).data).toEqual([])
    expect((await otherShop.client.from('orders').select().eq('id', order.id)).data).toEqual([])
    expect((await driver.client.from('orders').select().eq('id', order.id)).data).toHaveLength(1)
  })
})
