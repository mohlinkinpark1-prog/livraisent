/** Véhicules acceptés (même liste que la contrainte driver_profiles.vehicle_type). */
export const VEHICLE_TYPES = ['vélo', 'moto', 'scooter', 'voiture'] as const
export type VehicleType = (typeof VEHICLE_TYPES)[number]

export const VEHICLE_LABELS: Record<VehicleType, string> = {
  vélo: 'Vélo',
  moto: 'Moto',
  scooter: 'Scooter',
  voiture: 'Voiture',
}
