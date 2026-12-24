import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const notifyLater = vi.fn()
vi.mock('@/lib/notifications/later', () => ({ notifyLater }))
const rpc = vi.fn()
let claims: { sub: string } | null = { sub: 'u1' }
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getClaims: async () => ({ data: claims ? { claims } : null }) },
    rpc,
  }),
}))

const { createOrder, createOrders } = await import('@/lib/orders/create-order')

const valid = {
  shopId: '00000000-0000-4000-8000-0000000002a1',
  items: [{ productId: '00000000-0000-4000-8000-0000000002b1', quantity: 2 }],
  address: 'Cité 5 Juillet, Bab Ezzouar',
  lat: 36.7213,
  lng: 3.1828,
  notes: 'Bâtiment B',
}

describe('createOrder', () => {
  beforeEach(() => {
    claims = { sub: 'u1' }
    rpc.mockReset().mockResolvedValue({ data: { id: 'o1' }, error: null })
  })

  it('appelle create_order avec les identifiants et quantités seulement (aucun prix de produit)', async () => {
    await expect(createOrder(valid)).resolves.toEqual({ orderId: 'o1' })
    expect(rpc).toHaveBeenCalledWith('create_order', {
      p_shop_id: valid.shopId,
      p_items: [{ product_id: valid.items[0].productId, quantity: 2 }],
      p_address: valid.address,
      p_lat: valid.lat,
      p_lng: valid.lng,
      p_notes: 'Bâtiment B',
      p_delivery_fee_dzd: null,
    })
  })

  it('transmet le prix de livraison proposé par le client', async () => {
    await createOrder({ ...valid, deliveryFeeDzd: 250 })
    expect(rpc.mock.calls.at(-1)?.[1]).toMatchObject({ p_delivery_fee_dzd: 250 })
  })

  it('refuse un prix de livraison non entier', async () => {
    await expect(createOrder({ ...valid, deliveryFeeDzd: 99.5 })).resolves.toEqual({ error: 'Prix de livraison invalide' })
  })

  it('refuse sans connexion, sans appeler la base', async () => {
    claims = null
    await expect(createOrder(valid)).resolves.toEqual({ error: 'Connectez-vous pour commander' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('valide l’entrée avant la base (adresse vide, panier vide, coordonnées hors bornes)', async () => {
    await expect(createOrder({ ...valid, address: '  ' })).resolves.toEqual({ error: 'Choisissez une adresse de livraison' })
    await expect(createOrder({ ...valid, items: [] })).resolves.toEqual({ error: 'Panier vide' })
    await expect(createOrder({ ...valid, lat: 120 })).resolves.toEqual({ error: 'Position de livraison invalide' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('transmet les messages français de la base et masque les autres', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Produit indisponible : Pain' } })
    await expect(createOrder(valid)).resolves.toEqual({ error: 'Produit indisponible : Pain' })
    rpc.mockResolvedValueOnce({ data: null, error: { code: '23505', message: 'duplicate key value violates…' } })
    await expect(createOrder(valid)).resolves.toEqual({ error: 'La commande n’a pas pu être créée, réessayez' })
  })
})

describe('createOrders (panier multi-boutiques)', () => {
  beforeEach(() => {
    claims = { sub: 'u1' }
    rpc.mockReset()
  })

  it('une commande par boutique ; un refus n’empêche pas les autres', async () => {
    rpc
      .mockResolvedValueOnce({ data: { id: 'o1' }, error: null })
      .mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Boutique fermée à cette heure' } })
    const other = '00000000-0000-4000-8000-0000000002a2'
    const res = await createOrders(
      [
        { shopId: valid.shopId, items: valid.items },
        { shopId: other, items: valid.items },
      ],
      { address: valid.address, lat: valid.lat, lng: valid.lng, deliveryFeeDzd: 300 },
    )
    expect(res).toEqual({
      created: [{ shopId: valid.shopId, orderId: 'o1' }],
      failed: [{ shopId: other, error: 'Boutique fermée à cette heure' }],
    })
    expect(rpc).toHaveBeenCalledTimes(2)
  })

  it('le code promo sert pour la première commande acceptée seulement', async () => {
    rpc
      .mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Boutique fermée' } })
      .mockResolvedValueOnce({ data: { id: 'o2' }, error: null })
      .mockResolvedValueOnce({ data: { id: 'o3' }, error: null })
    const shops = ['1', '2', '3'].map((n) => ({ shopId: `00000000-0000-4000-8000-0000000002a${n}`, items: valid.items, deliveryFeeDzd: 200 + Number(n) }))
    await createOrders(shops, { address: valid.address, lat: valid.lat, lng: valid.lng, promoCode: 'BIENVENUE' })
    expect(rpc.mock.calls.map(([fn, p]) => [fn, p.p_promo_code, p.p_delivery_fee_dzd])).toEqual([
      ['create_order_with_promo', 'BIENVENUE', 201],
      ['create_order_with_promo', 'BIENVENUE', 202],
      ['create_order', undefined, 203],
    ])
  })

  it('refuse plus de trois boutiques ou une boutique en double', async () => {
    const g = { shopId: valid.shopId, items: valid.items }
    const common = { address: valid.address, lat: valid.lat, lng: valid.lng }
    expect(await createOrders([g, g], common)).toEqual({ error: 'Commande invalide' })
    expect(await createOrders([g, g, g, g], common)).toEqual({ error: 'Trois boutiques maximum par commande groupée' })
    expect(rpc).not.toHaveBeenCalled()
  })
})
