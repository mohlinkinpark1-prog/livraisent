export type Role = 'client' | 'boutique' | 'livreur' | 'admin'
export type OrderStatus =
  | 'pending'
  | 'accepted'
  | 'ready'
  | 'assigned'
  | 'picked_up'
  | 'delivered'
  | 'failed'
  | 'cancelled'
export type Profile = {
  id: string
  role: Role
  full_name: string
  phone: string | null
  is_active: boolean
}
export type LatLng = { lat: number; lng: number }
