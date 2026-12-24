import { translator, type T } from '@/lib/i18n/core'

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
export function formatAccuracy(accuracyM: number, t: T = translator('fr')): string {
  if (accuracyM >= 1000) return t('à {n} km près', { n: Math.round(accuracyM / 1000) })
  return t('à {n} m près', { n: Math.round(accuracyM) })
}

/** Arrondi stocké en base (entier, null si inconnu). */
export function accuracyToStore(accuracyM: number | null | undefined): number | null {
  return typeof accuracyM === 'number' && Number.isFinite(accuracyM) ? Math.round(accuracyM) : null
}
