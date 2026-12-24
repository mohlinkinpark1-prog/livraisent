import type { SupabaseClient } from '@supabase/supabase-js'
import { distanceKm, type Point } from '@/lib/geo/distance'
import type { OrderStatus } from '@/lib/types'

export type Course = {
  id: string
  customer_id: string
  status: OrderStatus
  total_dzd: number
  shop_amount_dzd: number
  /** La boutique a confirmé avoir reçu son argent (0035). */
  shop_paid_at?: string | null
  driver_amount_dzd: number
  /** Prix de la livraison, réduction comprise. */
  delivery_fee_dzd: number
  /** Réduction d'un code promo, rendue au livreur en points (0037). */
  delivery_discount_dzd: number
  delivery_address: string
  delivery_lat: number
  delivery_lng: number
  notes: string | null
  ready_at: string | null
  picked_up_at?: string | null
  /** Motif d'une course annulée ou impossible à livrer. */
  cancel_reason?: string | null
  scheduled_for?: string | null
  kind: 'shop' | 'errand'
  item_description: string | null
  recipient_phone: string | null
  /** Téléphone du client, donné au seul livreur assigné pendant la course (0024). */
  customer_phone?: string | null
  /** Achats avancés par le livreur (livraison libre) : budget, montant du ticket, photo. */
  purchase_budget_dzd?: number | null
  purchase_amount_dzd?: number | null
  receipt_path?: string | null
  /** Client pas encore confirmé par WhatsApp (0029, 0030). */
  needs_confirmation?: boolean
  shop: { name: string; address: string; lat: number; lng: number; phone: string | null } | null
  /** Lieu de retrait : la boutique, ou l'adresse de départ d'une livraison libre. */
  pickup: Pickup | null
}

export type DemandZone = Point & { orders: number }

export type Pickup = { name: string; address: string; lat: number; lng: number; phone: string | null }

type CourseRow = Omit<Course, 'pickup'> & {
  pickup_address: string | null
  pickup_lat: number | null
  pickup_lng: number | null
  pickup_phone: string | null
}

/** Ajoute le lieu de retrait commun aux commandes boutique et aux livraisons libres. */
export function withPickup(row: CourseRow): Course {
  const { pickup_address, pickup_lat, pickup_lng, pickup_phone, ...rest } = row
  let pickup: Pickup | null = row.shop
  if (row.kind === 'errand' && pickup_address && pickup_lat !== null && pickup_lng !== null) {
    pickup = { name: 'Point de départ', address: pickup_address, lat: pickup_lat, lng: pickup_lng, phone: pickup_phone }
  }
  return { ...rest, pickup }
}

export type CourseOffer = Course & {
  /** Du livreur à la boutique, null si sa position est inconnue. */
  toShopKm: number | null
  /** De la boutique au client. */
  tripKm: number | null
}

const COLUMNS =
  'id, customer_id, status, kind, total_dzd, shop_amount_dzd, shop_paid_at, driver_amount_dzd, delivery_fee_dzd, delivery_discount_dzd, delivery_address, delivery_lat, delivery_lng, notes, ready_at, picked_up_at, cancel_reason, scheduled_for, item_description, recipient_phone, purchase_budget_dzd, purchase_amount_dzd, receipt_path, needs_confirmation, pickup_address, pickup_lat, pickup_lng, pickup_phone, shop:shops(name, address, lat, lng, phone)'

/** Ajoute les distances et trie : boutiques les plus proches d'abord, puis les plus anciennes. */
export function rankOffers(courses: Course[], driver: Point | null): CourseOffer[] {
  return courses
    .map((c) => ({
      ...c,
      toShopKm: driver && c.pickup ? distanceKm(driver, c.pickup) : null,
      tripKm: c.pickup ? distanceKm(c.pickup, { lat: c.delivery_lat, lng: c.delivery_lng }) : null,
    }))
    .sort((a, b) => {
      if (a.toShopKm !== null && b.toShopKm !== null && a.toShopKm !== b.toShopKm) return a.toShopKm - b.toShopKm
      return (a.ready_at ?? '').localeCompare(b.ready_at ?? '')
    })
}

/** Courses prêtes sans livreur, sauf ses propres commandes (RLS : visibles des seuls livreurs actifs). */
export async function getOpenCourses(supabase: SupabaseClient, driver: Point | null, driverId: string): Promise<CourseOffer[]> {
  const { data, error } = await supabase
    .from('orders')
    .select(COLUMNS)
    .eq('status', 'ready')
    .is('driver_id', null)
    .neq('customer_id', driverId)
    .lte('ready_at', new Date().toISOString()) // courses programmées : visibles 30 min avant
    .order('ready_at', { ascending: true })
    .limit(50)
  if (error) throw new Error(`Impossible de charger les courses : ${error.message}`)
  return rankOffers(((data ?? []) as unknown as CourseRow[]).map(withPickup), driver)
}

/** Une course du livreur connecté (RLS : la sienne), null sinon. */
export async function getDriverCourse(supabase: SupabaseClient, orderId: string, driverId: string): Promise<Course | null> {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null
  const { data } = await supabase.from('orders').select(COLUMNS).eq('id', orderId).eq('driver_id', driverId).maybeSingle()
  return data ? withCustomerPhone(supabase, withPickup(data as unknown as CourseRow)) : null
}

/** Ajoute le numéro du client (null si la fonction manque ou si la course n'est plus en cours). */
async function withCustomerPhone(supabase: SupabaseClient, course: Course): Promise<Course> {
  if (course.status !== 'assigned' && course.status !== 'picked_up') return course
  const { data, error } = await supabase.rpc('get_course_customer_phone', { p_order_id: course.id })
  return { ...course, customer_phone: error ? null : ((data as string | null) ?? null) }
}

/** Courses en cours du livreur : aucune, une, ou deux sur le même trajet (0058). La plus ancienne d'abord. */
export async function getCurrentCourses(supabase: SupabaseClient, driverId: string): Promise<Course[]> {
  const { data } = await supabase
    .from('orders')
    .select(COLUMNS)
    .eq('driver_id', driverId)
    .in('status', ['assigned', 'picked_up'])
    .order('assigned_at')
  return ((data ?? []) as unknown as CourseRow[]).map(withPickup)
}

/** Courses ouvertes que le livreur peut ajouter à celle en cours, avec les km en plus. */
export async function getSecondCourses(supabase: SupabaseClient): Promise<Map<string, number>> {
  const { data } = await supabase.rpc('my_second_courses')
  return new Map(((data ?? []) as Array<{ order_id: string; extra_km: number }>).map((r) => [r.order_id, r.extra_km]))
}

/** Où partent le plus de commandes (0045) : des totaux par carré d'1 km. Vide si indisponible. */
export async function getDemandZones(supabase: SupabaseClient): Promise<DemandZone[]> {
  const { data, error } = await supabase.rpc('get_demand_zones')
  return error ? [] : ((data ?? []) as DemandZone[])
}
