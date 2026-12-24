import type { VehicleType } from '@/lib/driver/vehicles'

/** Espace privé des documents des livreurs (Supabase Storage). */
export const DRIVER_DOCS_BUCKET = 'driver-documents'

export const DOCUMENT_TYPES = ['identite', 'permis', 'plaque'] as const
export type DocumentType = (typeof DOCUMENT_TYPES)[number]

export const DOCUMENT_LABELS: Record<DocumentType, { title: string; hint: string }> = {
  identite: { title: 'Pièce d’identité', hint: 'Carte nationale ou passeport, recto, lisible' },
  permis: { title: 'Permis de conduire', hint: 'Recto, avec votre photo et la catégorie' },
  plaque: { title: 'Plaque d’immatriculation', hint: 'Photo du véhicule avec la plaque bien visible' },
}

export type VerificationStatus = 'none' | 'pending' | 'approved' | 'rejected'

/** Documents demandés selon le véhicule (même règle que private.required_driver_documents). */
export function requiredDocuments(vehicle: VehicleType | string): DocumentType[] {
  return vehicle === 'vélo' ? ['identite'] : ['identite', 'permis', 'plaque']
}

/** Chemin d'un document dans le bucket : « {id du livreur}/{type} ». */
export function documentPath(driverId: string, doc: DocumentType): string {
  return `${driverId}/${doc}`
}

/** Plaque algérienne, ex. « 12345 116 16 » : chiffres, espaces ou tirets (même règle que la base). */
export function normalizePlate(input: string): string {
  return input.trim().replace(/\s+/g, ' ').toUpperCase()
}
export function isValidPlate(input: string): boolean {
  return /^[0-9][0-9 -]{4,18}[0-9]$/.test(normalizePlate(input))
}

/** Taille finale d'une photo réduite : le plus grand côté ne dépasse pas `max`. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

/**
 * Réduit une photo du téléphone en JPEG (1600 px, qualité 0,8) : les photos
 * d'iPhone (HEIC, 4 à 8 Mo) passent ainsi sous la limite de 5 Mo.
 */
export async function compressPhoto(file: File, max = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const size = fitWithin(bitmap.width, bitmap.height, max)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, size.width, size.height)
  bitmap.close()
  // Pas toBlob : Chrome attend que la page soit au repos, et avec une carte animée l'envoi restait bloqué
  const [, data] = canvas.toDataURL('image/jpeg', 0.8).split(',')
  if (!data) throw new Error('Photo illisible')
  return new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/jpeg' })
}
