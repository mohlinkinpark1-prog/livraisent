import { describe, expect, it } from 'vitest'
import { planStops } from '@/lib/driver/stops'
import type { Course } from '@/lib/queries/courses'

const course = (id: string, status: 'assigned' | 'picked_up', pickupLat: number, deliveryLat: number): Course =>
  ({ id, status, kind: 'shop', delivery_address: `chez ${id}`, delivery_lat: deliveryLat, delivery_lng: 3, pickup: { name: id, address: `boutique ${id}`, lat: pickupLat, lng: 3, phone: null } }) as unknown as Course

const order = (stops: ReturnType<typeof planStops>) => stops.map((s) => `${s.kind} ${s.orderId}`)

describe('ordre des arrêts', () => {
  const from = { lat: 36, lng: 3 }

  it('récupère la deuxième en chemin avant de livrer la première', () => {
    expect(order(planStops(from, [course('a', 'picked_up', 36, 36.1), course('b', 'assigned', 36.02, 36.05)]))).toEqual(['pickup b', 'dropoff b', 'dropoff a'])
  })

  it('ne livre jamais avant d’avoir récupéré', () => {
    // La livraison de « a » est à côté du livreur, mais sa boutique est au bout
    expect(order(planStops(from, [course('a', 'assigned', 36.1, 36.001)]))).toEqual(['pickup a', 'dropoff a'])
  })

  it('marche sans position, et sans course', () => {
    expect(planStops(null, [course('a', 'assigned', 36.1, 36.2), course('b', 'picked_up', 36, 36.3)])).toHaveLength(3)
    expect(planStops(from, [])).toEqual([])
  })
})
