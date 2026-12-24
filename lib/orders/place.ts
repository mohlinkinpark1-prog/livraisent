/** Ce qui aide le livreur à trouver la porte sans appeler. */
export type Place = { landmark: string; photoPath: string | null }
export const EMPTY_PLACE: Place = { landmark: '', photoPath: null }

export function isEmptyPlace(p: Place): boolean {
  return !p.landmark.trim() && !p.photoPath
}
