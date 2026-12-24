import { describe, expect, it } from 'vitest'
import { distanceKm, formatKm } from '@/lib/geo/distance'
import { rankOffers, withPickup, type Course } from '@/lib/queries/courses'

const course = (id: string, shopLat: number, readyAt: string): Course => ({
  id,
  customer_id: 'c1',
  status: 'ready',
  total_dzd: 1200,
  shop_amount_dzd: 1000,
  driver_amount_dzd: 200, delivery_fee_dzd: 200, delivery_discount_dzd: 0,
  delivery_address: 'Bab Ezzouar',
  delivery_lat: 36.72,
  delivery_lng: 3.18,
  notes: null,
  ready_at: readyAt,
  kind: 'shop',
  item_description: null,
  recipient_phone: null,
  shop: { name: id, address: 'Alger', lat: shopLat, lng: 3.05, phone: null },
  pickup: { name: id, address: 'Alger', lat: shopLat, lng: 3.05, phone: null },
})

describe('distances', () => {
  it('Alger centre → Bab Ezzouar ≈ 12 km', () => {
    const km = distanceKm({ lat: 36.7538, lng: 3.0588 }, { lat: 36.7213, lng: 3.1834 })
    expect(km).toBeGreaterThan(11)
    expect(km).toBeLessThan(13)
  })

  it('affiche les mètres puis les kilomètres', () => {
    expect(formatKm(0.42)).toBe('400 m')
    expect(formatKm(0.01)).toBe('50 m')
    expect(formatKm(3.24)).toBe('3,2 km')
  })
})

describe('classement des courses', () => {
  const near = course('proche', 36.751, '2026-12-20T12:10:00Z')
  const far = course('loin', 36.9, '2026-12-20T12:00:00Z')

  it('boutique la plus proche du livreur d’abord', () => {
    const ranked = rankOffers([far, near], { lat: 36.75, lng: 3.05 })
    expect(ranked.map((o) => o.id)).toEqual(['proche', 'loin'])
    expect(ranked[0].toShopKm).toBeLessThan(1)
  })

  it('sans position du livreur : la plus ancienne d’abord, sans distance', () => {
    const ranked = rankOffers([near, far], null)
    expect(ranked.map((o) => o.id)).toEqual(['loin', 'proche'])
    expect(ranked[0].toShopKm).toBeNull()
    expect(ranked[0].tripKm).toBeGreaterThan(0)
  })
})

describe('lieu de retrait', () => {
  const base = {
    id: 'e1',
    customer_id: 'c1',
    status: 'ready' as const,
    total_dzd: 300,
    shop_amount_dzd: 0,
    driver_amount_dzd: 300, delivery_fee_dzd: 300, delivery_discount_dzd: 0,
    delivery_address: 'Sidi Amar',
    delivery_lat: 35.08,
    delivery_lng: -1.8,
    notes: null,
    ready_at: null,
    item_description: 'Un sac',
    recipient_phone: null,
  }
  it('une livraison libre part de son adresse de départ', () => {
    const c = withPickup({
      ...base,
      kind: 'errand',
      shop: null,
      pickup_address: 'Cité 200 logements',
      pickup_lat: 35.09,
      pickup_lng: -1.86,
      pickup_phone: '0555123456',
    })
    expect(c.pickup).toEqual({ name: 'Point de départ', address: 'Cité 200 logements', lat: 35.09, lng: -1.86, phone: '0555123456' })
    expect(c).not.toHaveProperty('pickup_address')
  })
  it('une commande part de la boutique', () => {
    const shop = { name: 'Superette', address: 'Ghazaouet', lat: 35.1, lng: -1.84, phone: null }
    const c = withPickup({ ...base, kind: 'shop', shop, pickup_address: null, pickup_lat: null, pickup_lng: null, pickup_phone: null })
    expect(c.pickup).toEqual(shop)
  })
})
