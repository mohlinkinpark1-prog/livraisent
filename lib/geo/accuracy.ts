/**
 * Précision d'une position (rayon en mètres donné par le navigateur).
 * Un PC sans GPS se localise par son adresse IP : la position peut être
 * fausse de plusieurs dizaines de kilomètres (ex. Oran au lieu de Ghazaouet).
 */
export const APPROX_THRESHOLD_M = 1000

export function isApproximate(accuracyM: number | null | undefined): boolean {
  return typeof accuracyM === 'number' && accuracyM > APPROX_THRESHOLD_M
}

/** « à 2 km près », « à 350 m près ». */
export function formatAccuracy(accuracyM: number): string {
  if (accuracyM >= 1000) return `à ${Math.round(accuracyM / 1000)} km près`
  return `à ${Math.round(accuracyM)} m près`
}

/** Arrondi stocké en base (entier, null si inconnu). */
export function accuracyToStore(accuracyM: number | null | undefined): number | null {
  return typeof accuracyM === 'number' && Number.isFinite(accuracyM) ? Math.round(accuracyM) : null
}
